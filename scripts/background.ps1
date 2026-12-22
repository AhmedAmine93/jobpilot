param([ValidateSet("install","start","stop","remove","status")] [string] $Action="status")
$ErrorActionPreference="Stop"
$name="JobPilot-Local"
if($Action -eq "install"){
  if(-not (Get-Command node -ErrorAction SilentlyContinue)){throw "Node.js 24+ requis."}
  if((Read-Host "Autoriser le démarrage de JobPilot au login utilisateur (oui/non)") -ne "oui"){return}
  $node=(Get-Command node).Source
  $root=(Resolve-Path "$PSScriptRoot\..").Path
  $act=New-ScheduledTaskAction -Execute $node -Argument ('"'+(Join-Path $root "server.mjs")+'"') -WorkingDirectory $root
  $trigger=New-ScheduledTaskTrigger -AtLogOn -User ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name)
  Register-ScheduledTask -TaskName $name -Action $act -Trigger $trigger -Description "JobPilot local, sans cloud obligatoire" -User ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -Force | Out-Null
} elseif($Action -eq "start"){Start-ScheduledTask -TaskName $name}
elseif($Action -eq "stop"){Stop-ScheduledTask -TaskName $name}
elseif($Action -eq "remove"){Unregister-ScheduledTask -TaskName $name -Confirm}
else{Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue}
