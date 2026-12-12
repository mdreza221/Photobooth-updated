
# Photobooth

## Offline Android app

Install `release/Skitto-Photo-Booth-1.0.19-Android.apk` on an Android 10 or later device with an up-to-date Android System WebView, then grant camera access. The APK is debug-signed for sideloading and includes the bordered Skitto sheet and Manual mode retakes. Enable Android Auto-rotate to use the booth in portrait or landscape.

The app saves the three originals and the 4.3 × 6.3-inch two-strip sheet to `Pictures/Skitto Photo Booth`.

### Print from the phone through Windows

1. Connect the phone and Windows PC to the same trusted Wi-Fi network or hotspot. Booth capture and transfer work without internet access.
2. Open the Windows EXE, press **Alt** to show the menu, and select **Skitto Photo Booth > Phone printing**. Select the Windows printer and keep the booth open. If Windows Firewall prompts, allow access on the private network.
3. On the finished sheet on the phone, select **Print Photo**. The phone looks for the PC. Enter the six-digit code displayed on Windows and select **Pair and print**. For later sheets, select **Print Photo → Print**. Pair again after restarting the Windows receiver.

If Wi-Fi blocks discovery, enter the manual address shown under the Windows pairing code.

The sheet and pairing code are sent over the local network. Successful submission means Windows queued the job. Phone jobs use the selected printer's Windows Printing preferences. Select 6.3 × 4.3-inch landscape paper and use the minimum borderless expansion if the driver offers that control. The app maps one complete strip to each half of the physical sheet. The **Android print** button remains available for a printer configured directly on the phone.

To rebuild on Windows with Node.js, a JDK, Android SDK platform 35, and build-tools 35.0.0 installed, run:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File android/package.ps1 -Sdk $env:ANDROID_HOME
```

## Offline Windows app

Run `release/Skitto-Photo-Booth-1.0.6-Windows.exe`. This is a portable Windows x64 app;
no installation, server, Python, database, or internet connection is needed.
Windows must allow camera access for desktop apps.

The app opens full screen. Press **Esc** to leave full screen or **F11** to toggle it.
Press **Alt** to access the app menu when hidden.

Choose Auto or Manual using the settings icon at the top right. Click **Start Now**, then select **Skitto Yellow** or **Skitto Purple** to open the camera. In regular builds, saved custom artwork is available through **Start with custom template** in settings.
In Manual mode, review each shot and select **Retake** or **Use photo**.
After the third photo, the app automatically saves in `Documents\Skitto Photo Booth`:

- `Photo Strips\YYYY-MM-DD\<session>.jpg`: finished strips.
- `Original Photos\YYYY-MM-DD\<session>\`: three individual JPEGs.
- `Sessions\YYYY-MM-DD\<session>\session.json`: session details.

Photos saved by earlier Pond's builds remain in their original folder.

Use **Skitto Photo Booth > Open saved photos folder** in the app menu to find the actual
folder (including PCs with a redirected Documents folder). The app stores its
gallery index, templates, and settings locally in `index.json` in that folder.
Keep this folder when moving or replacing the EXE. Copying the EXE alone does not
copy photos. Deleting a session from the gallery preserves the captured files.
Photos save automatically without a confirmation card on the result page.

The local admin uses the existing login `admin@photobooth.app` / `admin123`.
It is accessible from **Skitto Photo Booth > Admin** and is not a remote server.

To rebuild from source (internet is required for initial dependency downloads):

```powershell
npm.cmd install
npm.cmd run desktop:package
```

Output: `release/Skitto-Photo-Booth-1.0.6-Windows.exe`.
Run `npm.cmd run test:desktop` for file persistence tests and
`npm.cmd run test:desktop:smoke` for offline UI and simulated-camera tests.
The latter stores test captures separately in `.desktop-test-data`.

  This is a code bundle for Design Interface. The original project is available at https://www.figma.com/design/gsbNz9UqWVKWrKtDEYuhWo/Design-Interface.

## Database and API (XAMPP MySQL)

1. Start MySQL from the XAMPP Control Panel.
2. Import `backend/database.sql` in phpMyAdmin, or run:
   `C:\xampp\mysql\bin\mysql.exe -u root < backend\database.sql`
3. Copy/edit `backend/.env` if your MySQL root account has a password.
4. Install and start the API:
   `python -m pip install -r backend\requirements.txt`
   `python -m uvicorn backend.main:app --host 0.0.0.0 --port 8000`

The default admin login is `admin@photobooth.app` / `admin123`. Change it in
`backend/.env` before first API startup.

## Frontend

Run `npm install`, then:
`npm run dev -- --host 0.0.0.0 --port 5173`

The frontend automatically contacts the API on port 8000 using the same hostname
used to open the site. To override it, set `VITE_API_URL`.

Printing: click **Print Photo** to open the printer dialog with two identical 2 x 6-inch strips side by side on one 4 x 6-inch (4R) sheet. Cut down the middle to separate them. Choose 4 x 6-inch paper, portrait orientation, no margins, and 100% scale in the printer driver. The print contains only the strips, with no app controls or QR card. Camera previews and saved photos keep the camera's original orientation.

Template upload: open the top-right settings, choose Upload / update template, select a vertical 1:3 PNG or JPG (up to 8 MB), adjust the three photo openings in the preview if needed, and click Save template. Reset to default restores the bundled artwork. The template is saved in this device's app profile and used for future captures and printing.

Special fixed-template 4R build: set `VITE_FIXED_BUILD=true` before running `npm run desktop:package`. Start Now opens the camera. This edition hides upload and download controls and automatically saves a 1280 x 1875 JPG with Skitto Yellow on the left and Skitto Purple on the right, using the same three photos in both strips. The desktop print dialog lays out the artwork on a 6.3 x 4.3-inch landscape page, with one complete strip on each half. The EXE is written with the `Fixed-4R-Windows.exe` suffix; regular builds retain template controls.
