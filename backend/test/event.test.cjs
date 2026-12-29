const {test}=require('node:test');
const assert=require('node:assert/strict');
const {isEvent,historyLimit}=require('../dist/event.js');
test('history limits',()=>{assert.equal(historyLimit('500'),100);assert.equal(historyLimit('-1'),1);assert.equal(historyLimit('bad'),30);});
test('valid empty event',()=>assert.equal(isEvent({id:'a',timestamp:new Date().toISOString(),source:'image',model:'yolo',width:32,height:32,latencyMs:1,count:0,counts:{},detections:[]}),true));
test('malformed event',()=>assert.equal(isEvent({id:'a'}),false));
