param([Parameter(Mandatory=$true)][string]$ImagePath,[string]$BaseUrl="http://localhost:8080")
$ErrorActionPreference="Stop"
if (!(Test-Path $ImagePath)) { throw "Image file not found" }
$ext=[IO.Path]::GetExtension($ImagePath).ToLower()
if ($ext -eq ".png") { $mime="image/png" } elseif ($ext -in @(".jpg",".jpeg")) {$mime="image/jpeg"} else { throw "Use JPEG or PNG" }
Invoke-RestMethod "$BaseUrl/api/health" | Out-Host
$event=Invoke-RestMethod -Method Post -Uri "$BaseUrl/api/detect?source=image" -ContentType $mime -InFile $ImagePath -TimeoutSec 150
if (!$event.id -or $null -eq $event.count) {throw "Invalid response"}
Write-Host "Inference returned event $($event.id) with $($event.count) detections."
$found=$false
for ($i=0;$i -lt 20;$i++) {
  $history=Invoke-RestMethod "$BaseUrl/api/history?limit=100"
  if (@($history | Where-Object {$_.id -eq $event.id}).Count -eq 1) {$found=$true;break}
  Start-Sleep -Seconds 1
}
if (!$found) {throw "Event not found exactly once in recent history. Check backend/Kafka/MongoDB."}
Write-Host "PASS: real inference event reached persisted history."
