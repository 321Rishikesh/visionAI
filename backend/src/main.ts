import 'reflect-metadata';
import { Module, Controller, Get, Post, Query, Req, Res, HttpException, Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { WebSocketGateway, WebSocketServer, OnGatewayConnection } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { MongoClient, Collection, ObjectId } from 'mongodb';
import { Kafka, Consumer } from 'kafkajs';
import { Request, Response, raw } from 'express';
import { randomBytes, createHmac, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { DetectionEvent, isEvent, historyLimit } from './event';

type User = { _id?: ObjectId; id: string; fullName: string; email: string; passwordHash: string; createdAt: Date; updatedAt: Date };
type SessionUser = { id: string; fullName: string; email: string };
type AuthRequest = Request & { user?: SessionUser };
const cookieName = 'visiontrack_session';
const csrfCookie = 'visiontrack_csrf';
const jwtSecret = process.env.JWT_SECRET || 'development-only-change-this-secret';
const secureCookies = process.env.COOKIE_SECURE === 'true';

function signJwt(user: SessionUser) { const h = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url'); const p = Buffer.from(JSON.stringify({ sub: user.id, exp: Math.floor(Date.now() / 1000) + Number(process.env.JWT_EXPIRES_SECONDS || 604800), ...user })).toString('base64url'); const input = `${h}.${p}`; return `${input}.${createHmac('sha256', jwtSecret).update(input).digest('base64url')}`; }
function verifyJwt(token: string | undefined): SessionUser | null { try { if (!token) return null; const [h, p, s] = token.split('.'); if (!h || !p || !s) return null; const expected = createHmac('sha256', jwtSecret).update(`${h}.${p}`).digest('base64url'); if (s.length !== expected.length || !timingSafeEqual(Buffer.from(s), Buffer.from(expected))) return null; const value = JSON.parse(Buffer.from(p, 'base64url').toString()) as SessionUser & { exp: number; sub: string }; return value.exp > Date.now() / 1000 && typeof value.sub === 'string' ? { id: value.sub, fullName: value.fullName, email: value.email } : null; } catch { return null; } }
function cookieValue(req: Request, name: string) { return req.headers.cookie?.split(';').map(v => v.trim()).find(v => v.startsWith(`${name}=`))?.slice(name.length + 1); }
function requireUser(req: AuthRequest) { const user = verifyJwt(cookieValue(req, cookieName)); if (!user) throw new HttpException('Authentication required', 401); req.user = user; return user; }
function setAuthCookie(res: Response, user: SessionUser) { res.cookie(cookieName, signJwt(user), { httpOnly: true, secure: secureCookies, sameSite: 'lax', maxAge: Number(process.env.JWT_EXPIRES_SECONDS || 604800) * 1000, path: '/' }); }
function csrfValid(req: Request) { return !!req.headers['x-csrf-token'] && req.headers['x-csrf-token'] === cookieValue(req, csrfCookie); }
function credentials(body: any) { const fullName = typeof body?.fullName === 'string' ? body.fullName.trim() : ''; const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''; const password = typeof body?.password === 'string' ? body.password : ''; if (fullName.length < 2 || fullName.length > 100) throw new HttpException('Full name must be 2–100 characters', 400); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new HttpException('Enter a valid email address', 400); if (password.length < 8 || password.length > 72) throw new HttpException('Password must be 8–72 characters', 400); return { fullName, email, password }; }

@Injectable()
class AuthStore implements OnModuleInit, OnModuleDestroy {
  private mongo = new MongoClient(process.env.MONGO_URL || 'mongodb://localhost:27017'); users!: Collection<User>;
  async onModuleInit() { await this.mongo.connect(); this.users = this.mongo.db('visiontrack').collection<User>('users'); await this.users.createIndex({ email: 1 }, { unique: true }); await this.users.createIndex({ id: 1 }, { unique: true }); }
  async onModuleDestroy() { await this.mongo.close(); }
  async register(input: { fullName: string; email: string; password: string }) { const now = new Date(); const user: User = { id: new ObjectId().toHexString(), fullName: input.fullName, email: input.email, passwordHash: await bcrypt.hash(input.password, 12), createdAt: now, updatedAt: now }; try { await this.users.insertOne(user); } catch (e: any) { if (e?.code === 11000) throw new HttpException('An account with this email already exists', 409); throw e; } return { id: user.id, fullName: user.fullName, email: user.email }; }
  async login(email: string, password: string) { const user = await this.users.findOne({ email }); if (!user || !(await bcrypt.compare(password, user.passwordHash))) throw new HttpException('Invalid email or password', 401); return { id: user.id, fullName: user.fullName, email: user.email }; }
  async get(id: string) { const user = await this.users.findOne({ id }); return user && { id: user.id, fullName: user.fullName, email: user.email }; }
}

@Controller('api/auth')
class AuthController {
  private attempts = new Map<string, { count: number; since: number }>(); constructor(private readonly auth: AuthStore) {}
  @Get('csrf') csrf(@Res({ passthrough: true }) res: Response) { const token = randomBytes(24).toString('hex'); res.cookie(csrfCookie, token, { httpOnly: false, secure: secureCookies, sameSite: 'lax', maxAge: 3600000, path: '/' }); return { csrfToken: token }; }
  @Post('register') async register(@Req() req: Request, @Res({ passthrough: true }) res: Response) { if (!csrfValid(req)) throw new HttpException('Invalid CSRF token', 403); const input = credentials(req.body); if (input.password !== req.body.confirmPassword) throw new HttpException('Passwords do not match', 400); const user = await this.auth.register(input); setAuthCookie(res, user); return { user }; }
  @Post('login') async login(@Req() req: Request, @Res({ passthrough: true }) res: Response) { if (!csrfValid(req)) throw new HttpException('Invalid CSRF token', 403); const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : ''; const password = typeof req.body?.password === 'string' ? req.body.password : ''; const now = Date.now(); const ip = req.ip || 'unknown'; const state = this.attempts.get(ip) || { count: 0, since: now }; if (now - state.since > 600000) { state.count = 0; state.since = now; } if (++state.count > 10) throw new HttpException('Too many login attempts. Try again later.', 429); const user = await this.auth.login(email, password); this.attempts.delete(ip); setAuthCookie(res, user); return { user }; }
  @Post('logout') logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) { if (!csrfValid(req)) throw new HttpException('Invalid CSRF token', 403); res.clearCookie(cookieName, { httpOnly: true, secure: secureCookies, sameSite: 'lax', path: '/' }); return { ok: true }; }
  @Get('me') async me(@Req() req: AuthRequest) { const session = requireUser(req); const user = await this.auth.get(session.id); if (!user) throw new HttpException('Session user no longer exists', 401); return { user }; }
}

@WebSocketGateway({ transports: ['websocket', 'polling'] })
class LiveGateway implements OnGatewayConnection {
  @WebSocketServer() server!: Server;
  handleConnection(socket: Socket) { const user = verifyJwt(cookieValue({ headers: { cookie: socket.handshake.headers.cookie } } as Request, cookieName)); if (!user) return socket.disconnect(true); socket.data.user = user; void socket.join(`user:${user.id}`); }
  broadcast(event: DetectionEvent) { if (event.userId) this.server?.to(`user:${event.userId}`).emit('detection', event); }
}
@Injectable()
class EventStore implements OnModuleInit, OnModuleDestroy {
  private mongo = new MongoClient(process.env.MONGO_URL || 'mongodb://localhost:27017'); private consumer?: Consumer; private collection!: Collection<DetectionEvent>;
  constructor(private readonly live: LiveGateway) {}
  async onModuleInit() { await this.mongo.connect(); this.collection = this.mongo.db('visiontrack').collection<DetectionEvent>('detections'); await this.collection.createIndex({ id: 1 }, { unique: true }); await this.collection.createIndex({ userId: 1, timestamp: -1 }); if (process.env.KAFKA_ENABLED === 'false') return; this.consumer = new Kafka({ clientId: 'visiontrack-api', brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','), ssl: process.env.KAFKA_SSL === 'true', sasl: process.env.KAFKA_USERNAME && process.env.KAFKA_PASSWORD ? { mechanism: (process.env.KAFKA_SASL_MECHANISM || 'plain') as 'plain', username: process.env.KAFKA_USERNAME, password: process.env.KAFKA_PASSWORD } : undefined, retry: { retries: 10 } }).consumer({ groupId: 'visiontrack-history-v2' }); await this.consumer.connect(); await this.consumer.subscribe({ topic: process.env.KAFKA_TOPIC || 'visiontrack.detections', fromBeginning: true }); await this.consumer.run({ eachMessage: async ({ message }) => { if (!message.value) return; let value: unknown; try { value = JSON.parse(message.value.toString()); } catch { return; } if (isEvent(value) && value.userId) await this.save(value); } }); }
  async save(value: DetectionEvent) { const result = await this.collection.updateOne({ id: value.id }, { $setOnInsert: value }, { upsert: true }); if (result.upsertedCount) this.live.broadcast(value); }
  async history(userId: string, limit: number) { return this.collection.find({ userId }, { projection: { _id: 0, userId: 0 } }).sort({ timestamp: -1 }).limit(limit).toArray(); }
  async onModuleDestroy() { if (this.consumer) await this.consumer.disconnect(); await this.mongo.close(); }
}
@Controller('api')
class ApiController {
  constructor(private readonly store: EventStore) {}
  @Get('health') health() { return { status: 'up' }; }
  @Get('history') history(@Req() req: AuthRequest, @Query('limit') limit: string) { return this.store.history(requireUser(req).id, historyLimit(limit)); }
  @Post('detect') async detect(@Req() req: AuthRequest, @Query('source') source = 'image') { const user = requireUser(req); if (!csrfValid(req)) throw new HttpException('Invalid CSRF token', 403); if (!['image', 'video', 'webcam'].includes(source)) throw new HttpException('Invalid source', 400); if (!Buffer.isBuffer(req.body) || !req.body.length) throw new HttpException('Send a JPEG or PNG frame', 400); const type = req.headers['content-type'] || ''; if (!/^image\/(jpeg|png)(;|$)/.test(type)) throw new HttpException('Expected JPEG or PNG', 415); let response: globalThis.Response; try { response = await fetch(`${process.env.INFERENCE_URL || 'http://localhost:8000'}/detect?source=${source}`, { method: 'POST', headers: { 'Content-Type': type, 'X-User-Id': user.id, 'X-Inference-Token': process.env.INFERENCE_TOKEN || '' }, body: new Uint8Array(req.body), signal: AbortSignal.timeout(120000) }); } catch { throw new HttpException('Inference service unavailable', 503); } if (!response.ok) { const data = await response.json().catch(() => ({ detail: 'Inference failed' })) as { detail?: string }; throw new HttpException(data.detail || 'Inference failed', response.status); } const data: any = await response.json(); if (!isEvent(data) || data.userId !== user.id) throw new HttpException('Invalid inference response', 502); if (process.env.KAFKA_ENABLED === 'false') await this.store.save(data); return data; }
}
@Module({ controllers: [AuthController, ApiController], providers: [AuthStore, LiveGateway, EventStore] }) class AppModule {}
async function bootstrap() { const app = await NestFactory.create(AppModule); app.enableCors({ origin: process.env.FRONTEND_URL || true, credentials: true }); app.use('/api/detect', raw({ type: ['image/jpeg', 'image/png'], limit: '5mb' })); app.enableShutdownHooks(); await app.listen(Number(process.env.PORT || 3000), '0.0.0.0'); }
bootstrap().catch(e => { console.error(e); process.exit(1); });
