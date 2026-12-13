const { BrowserWindow, nativeImage } = require('electron');
const { spawn } = require('node:child_process');
const path = require('node:path');

function isFixedSheet({ width, height }) {
  return (width === 1280 && height === 1875) || (width === 1290 && height === 1890);
}

function isExtendedStripSheet({ width, height }) {
  return width === 1200 && height === 1890;
}

function isEventSheet(size) {
  return isExtendedStripSheet(size) || (size.width === 1200 && size.height === 1800);
}

function isPhoneSheet(size) {
  return isEventSheet(size) || isFixedSheet(size);
}

const PRINT_OPTIONS = {
  silent: false,
  printBackground: true,
  landscape: false,
  margins: { marginType: 'none' },
  pageSize: { width: 101600, height: 152400 },
  header: '',
  footer: '',
};

async function createStripWindow(parent, image) {
  if (typeof image !== 'string' || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(image) || image.length > 30_000_000) {
    throw new Error('Invalid photo strip');
  }
  const size = nativeImage.createFromDataURL(image).getSize();
  const portraitSheet = isEventSheet(size);
  const fullSheet = !portraitSheet && size.width / size.height > 0.5;
  const paperWidth = fullSheet ? '6.3in' : '4in';
  const paperHeight = fullSheet ? '4.3in' : isExtendedStripSheet(size) ? '6.3in' : '6in';
  const window = new BrowserWindow({
    show: false, parent, width: 1200, height: 1800, title: 'Print Photo',
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Photo Strip</title>
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
    <style>@page{size:${paperWidth} ${paperHeight};margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0;width:${paperWidth};height:${paperHeight};background:white;overflow:hidden}body{display:flex;position:relative}img{display:block;flex:0 0 2in;width:2in;height:6in;object-fit:contain;transform:none;print-color-adjust:exact;-webkit-print-color-adjust:exact}img.portrait-sheet{flex-basis:4in;width:4in;height:${paperHeight}}img.full-sheet{position:absolute;left:50%;top:50%;width:4.3in;height:6.3in;object-fit:fill;transform:translate(-50%,-50%) rotate(90deg)}</style>
    </head><body><img class="${fullSheet ? 'full-sheet' : portraitSheet ? 'portrait-sheet' : ''}" src="${image}" alt="Photo strip, copy 1">${fullSheet || portraitSheet ? '' : `<img src="${image}" alt="Photo strip, copy 2">`}</body></html>`;
  try {
    await window.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    await window.webContents.executeJavaScript('Promise.all(Array.from(document.images, image => image.decode()))');
    return window;
  } catch (error) { window.destroy(); throw error; }
}

async function printStrip(parent, image, options = {}) {
  const window = await createStripWindow(parent, image);
  const size = nativeImage.createFromDataURL(image).getSize();
  const sheetOptions = isFixedSheet(size)
    ? { landscape: true, pageSize: { width: 109220, height: 160020 } }
    : isExtendedStripSheet(size) ? { pageSize: { width: 101600, height: 160020 } } : {};
  try {
    return await new Promise((resolve, reject) => {
      window.webContents.print({ ...PRINT_OPTIONS, ...sheetOptions, ...options }, (success, reason) => {
        if (success) resolve({ printed: true });
        else if (/cancel/i.test(reason || '')) resolve({ printed: false });
        else reject(new Error(reason || 'Unable to print. Check that a printer is connected.'));
      });
    });
  } finally { if (!window.isDestroyed()) window.destroy(); }
}
const WINDOWS_PRINT_SCRIPT = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$stream = [IO.MemoryStream]::new()
$document = [Drawing.Printing.PrintDocument]::new()
$image = $null
try {
    [Console]::OpenStandardInput().CopyTo($stream)
    $stream.Position = 0
    $image = [Drawing.Image]::FromStream($stream)
    $document.PrinterSettings.PrinterName = $env:SKITTO_PRINT_DEVICE
    if (!$document.PrinterSettings.IsValid) {
        throw 'The selected Windows printer is unavailable.'
    }
    $document.DefaultPageSettings = $document.PrinterSettings.DefaultPageSettings
    $document.DocumentName = 'We For Us'
    if ($image.Width -eq 1200 -and $image.Height -eq 1890) {
        $photoPaper = $document.PrinterSettings.PaperSizes | Where-Object {
            ($_.Width -eq 400 -and $_.Height -eq 630) -or ($_.Width -eq 630 -and $_.Height -eq 400)
        } | Select-Object -First 1
        if (!$photoPaper) { $photoPaper = [Drawing.Printing.PaperSize]::new('4 x 6.3 in', 400, 630) }
        $document.DefaultPageSettings.PaperSize = $photoPaper
        $document.DefaultPageSettings.Landscape = ($photoPaper.Width -gt $photoPaper.Height)
    } elseif ($image.Width -eq 1200 -and $image.Height -eq 1800) {
        $photoPaper = $document.PrinterSettings.PaperSizes | Where-Object {
            ($_.Width -eq 400 -and $_.Height -eq 600) -or ($_.Width -eq 600 -and $_.Height -eq 400)
        } | Select-Object -First 1
        if ($photoPaper) {
            $document.DefaultPageSettings.PaperSize = $photoPaper
            $document.DefaultPageSettings.Landscape = ($photoPaper.Width -gt $photoPaper.Height)
        }
    }
    $document.PrintController = [Drawing.Printing.StandardPrintController]::new()
    $document.add_PrintPage({
        param($sender, $page)
        # With OriginAtMargins disabled, the drawing origin is the printable area's top left.
        $area = $page.PageSettings.PrintableArea
        $paper = $page.PageBounds
        if ($paper.Width -gt $paper.Height) {
            $image.RotateFlip([Drawing.RotateFlipType]::Rotate90FlipNone)
        }
        # Map the sheet's two equal halves to the two halves of the physical paper.
        # Enlarging the sheet would crop only the outside edge of each copy.
        $target = [Drawing.RectangleF]::new(
            -$area.X, -$area.Y, $paper.Width, $paper.Height)
        $page.Graphics.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $page.Graphics.DrawImage($image, $target)
    })
    $document.Print()
} finally {
    if ($null -ne $image) { $image.Dispose() }
    $document.Dispose()
    $stream.Dispose()
}
`;

async function printPhoneSheet(parent, bytes, deviceName) {
  if (process.platform !== 'win32') {
    const image = 'data:image/jpeg;base64,' + bytes.toString('base64');
    const result = await printStrip(parent, image, { silent: true, deviceName });
    if (!result.printed) throw new Error('The printer did not queue the print.');
    return;
  }

  const powershell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32',
    'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const command = Buffer.from(WINDOWS_PRINT_SCRIPT, 'utf16le').toString('base64');
  await new Promise((resolve, reject) => {
    const job = spawn(powershell, ['-NoProfile', '-NonInteractive', '-EncodedCommand', command], {
      env: { ...process.env, SKITTO_PRINT_DEVICE: deviceName },
      stdio: ['pipe', 'ignore', 'ignore'],
      windowsHide: true,
    });
    job.once('error', reject);
    job.once('close', code => {
      if (code === 0) resolve();
      else reject(new Error('Windows could not queue the photo. Check the selected printer and its printing preferences.'));
    });
    // The process exit reports failures even when PowerShell closes stdin early.
    job.stdin.on('error', () => {});
    job.stdin.end(bytes);
  });
}

module.exports = { printStrip, printPhoneSheet, createStripWindow, isFixedSheet, isPhoneSheet, PRINT_OPTIONS };
