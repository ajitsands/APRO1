Add-Type -AssemblyName System.Drawing
$iconPath = "e:\attendance\mobile\mobile_fix\assets\images\icon.png"
$outputPath = "e:\attendance\mobile\mobile_fix\assets\images\icon_fixed.png"

try {
    $img = [System.Drawing.Image]::FromFile($iconPath)
    $img.Save($outputPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $img.Dispose()
    
    # Replace original and update other assets
    Move-Item -Force $outputPath $iconPath
    Copy-Item -Force $iconPath "e:\attendance\mobile\mobile_fix\assets\images\adaptive-icon.png"
    Copy-Item -Force $iconPath "e:\attendance\mobile\mobile_fix\assets\images\splash-icon.png"
    
    Write-Host "Assets repaired successfully."
} catch {
    Write-Error "Failed to repair assets: $_"
}
