package com.skitto.photobooth;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.pdf.PdfDocument;
import android.net.Uri;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;
import android.print.PrintManager;
import android.print.pdf.PrintedPdfDocument;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import android.widget.TextView;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.text.InputType;
import java.io.ByteArrayInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URLConnection;
import java.net.HttpURLConnection;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.SocketTimeoutException;
import java.net.Proxy;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.Collections;
import java.util.UUID;
import org.json.JSONArray;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String ORIGIN = "https://" + HOST;
    private static final int CAMERA_REQUEST = 1;
    private PermissionRequest pendingCamera;
    private WebView web;
    private BoothAssets boothAssets;
    private boolean phonePrintPending;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(22, 14, 41));
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        web.addJavascriptInterface(new BoothBridge(), "skittoAndroid");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("data".equals(uri.getScheme()) || "blob".equals(uri.getScheme())) return null;
                String path = uri.getPath();
                if (!isLocal(uri) || !"GET".equals(request.getMethod()) || path == null || path.contains("..")) return missing();
                String file = path.isEmpty() || path.equals("/") ? "index.html" : path.substring(1);
                try {
                    String type = URLConnection.guessContentTypeFromName(file);
                    if (file.endsWith(".html")) type = "text/html";
                    else if (file.endsWith(".js")) type = "text/javascript";
                    else if (file.endsWith(".css")) type = "text/css";
                    else if (file.endsWith(".woff2")) type = "font/woff2";
                    else if (file.endsWith(".woff")) type = "font/woff";
                    return new WebResourceResponse(type == null ? "application/octet-stream" : type,
                            type != null && type.startsWith("text/") ? "UTF-8" : null,
                            200, "OK", java.util.Collections.emptyMap(), boothAssets.open(file));
                } catch (IOException error) {
                    if (!file.equals("favicon.ico")) Log.e("SkittoBooth", "Missing bundled file: " + file, error);
                    return missing();
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                if (!isLocal(request.getOrigin()) || pendingCamera != null
                        || !Arrays.asList(request.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) {
                    request.deny();
                } else if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    grantCamera(request);
                } else {
                    pendingCamera = request;
                    requestPermissions(new String[] {Manifest.permission.CAMERA}, CAMERA_REQUEST);
                }
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                if (pendingCamera == request) pendingCamera = null;
            }
        });
        setContentView(web);
        loadBooth();
    }

    private void loadBooth() {
        try {
            boothAssets = new BoothAssets(getApplicationInfo().sourceDir);
            try (InputStream entry = boothAssets.open("index.html")) {
                if (entry.read() < 0) throw new IOException("Empty booth entry page");
            }
            web.loadUrl(ORIGIN + "/");
        } catch (IOException error) {
            Log.e("SkittoBooth", "Could not read the booth entry page", error);
            TextView message = new TextView(this);
            message.setGravity(Gravity.CENTER);
            message.setPadding(32, 32, 32, 32);
            message.setBackgroundColor(Color.rgb(22, 14, 41));
            message.setTextColor(Color.WHITE);
            message.setTextSize(18);
            message.setText("We For Us could not read its bundled files. Reinstall the APK and try again.");
            setContentView(message);
        }
    }

    private static boolean isLocal(Uri uri) {
        return uri != null && "https".equals(uri.getScheme()) && HOST.equals(uri.getHost())
                && (uri.getPort() == -1 || uri.getPort() == 443);
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                java.util.Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    private static void grantCamera(PermissionRequest request) {
        request.grant(new String[] {PermissionRequest.RESOURCE_VIDEO_CAPTURE});
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code != CAMERA_REQUEST || pendingCamera == null) return;
        PermissionRequest request = pendingCamera;
        pendingCamera = null;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) grantCamera(request);
        else request.deny();
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    @Override protected void onDestroy() {
        web.removeJavascriptInterface("skittoAndroid");
        web.destroy();
        if (boothAssets != null) {
            try { boothAssets.close(); } catch (IOException error) {
                Log.e("SkittoBooth", "Could not close bundled files", error);
            }
        }
        super.onDestroy();
    }

    private static byte[] jpeg(String data) {
        String prefix = "data:image/jpeg;base64,";
        if (data == null || !data.startsWith(prefix) || data.length() > 30_000_000) {
            throw new IllegalArgumentException("Invalid JPEG");
        }
        return Base64.decode(data.substring(prefix.length()), Base64.DEFAULT);
    }

    private final class BoothBridge {
        @JavascriptInterface public String saveSession(String photosJson, String sheet) {
            List<Uri> files = new ArrayList<>();
            ContentResolver resolver = getContentResolver();
            String id = UUID.randomUUID().toString();
            try {
                JSONArray photos = new JSONArray(photosJson);
                if (photos.length() != 1 && photos.length() != 3) return "";
                for (int i = 0; i < photos.length(); i++) {
                    savePhoto(files, "Original Photos/" + id, "photo-" + (i + 1) + ".jpg", jpeg(photos.getString(i)));
                }
                savePhoto(files, "Photo Strips", "We-For-Us-" + id + ".jpg", jpeg(sheet));
                ContentValues ready = new ContentValues();
                ready.put(MediaStore.Images.Media.IS_PENDING, 0);
                for (Uri file : files) {
                    if (resolver.update(file, ready, null, null) != 1) throw new IOException("Could not publish photo");
                }
                return id;
            } catch (Exception error) {
                for (Uri file : files) {
                    try { resolver.delete(file, null, null); } catch (RuntimeException ignored) {}
                }
                return "";
            }
        }

        @JavascriptInterface public void printSheet(String sheet) {
            byte[] image = jpeg(sheet);
            runOnUiThread(() -> showPhonePrint(image));
        }
    }

    private static final int PHONE_PRINT_PORT = 47853;

    private void showPhonePrint(byte[] image) {
        if (phonePrintPending) return;
        android.content.SharedPreferences pairing = getSharedPreferences("phone_print", MODE_PRIVATE);
        String pc = pairing.getString("address", "");
        String token = pairing.getString("token", "");
        if (isPrintAddress(pc) && token.matches("[A-Za-z0-9_-]{22}")) {
            new AlertDialog.Builder(this).setTitle("Print photo")
                    .setMessage("Send this sheet to your paired PC?")
                    .setPositiveButton("Print", (dialog, button) -> submitToPc(pc, token, false, image))
                    .setNeutralButton("Change PC", (dialog, button) -> findPrintPc(image))
                    .setNegativeButton("Cancel", null).show();
        } else {
            findPrintPc(image);
        }
    }

    private void findPrintPc(byte[] image) {
        AlertDialog searching = new AlertDialog.Builder(this).setTitle("Finding your PC…")
                .setMessage("Keep Phone printing open on your Windows PC.")
                .setNeutralButton("Enter address", (dialog, button) -> showPairing("", image))
                .setNegativeButton("Cancel", null).show();
        new Thread(() -> {
            String[] addresses = discoverPrintPcs();
            runOnUiThread(() -> {
                if (!searching.isShowing() || isFinishing() || isDestroyed()) return;
                searching.dismiss();
                if (addresses.length <= 1) {
                    showPairing(addresses.length == 1 ? addresses[0] : "", image);
                } else {
                    new AlertDialog.Builder(this).setTitle("Choose your PC")
                            .setItems(addresses, (dialog, index) -> showPairing(addresses[index], image))
                            .setNeutralButton("Enter address", (dialog, button) -> showPairing("", image))
                            .setNegativeButton("Cancel", null).show();
                }
            });
        }, "skitto-discovery").start();
    }

    private static String[] discoverPrintPcs() {
        Set<String> found = new LinkedHashSet<>();
        byte[] query = "SKITTO_PRINT_DISCOVER_V1".getBytes(StandardCharsets.UTF_8);
        try (DatagramSocket socket = new DatagramSocket()) {
            socket.setBroadcast(true);
            Set<InetAddress> targets = new LinkedHashSet<>();
            targets.add(InetAddress.getByName("255.255.255.255"));
            java.util.Enumeration<NetworkInterface> interfaces = NetworkInterface.getNetworkInterfaces();
            for (NetworkInterface network : interfaces == null ? Collections.<NetworkInterface>emptyList() : Collections.list(interfaces)) {
                if (!network.isUp() || network.isLoopback()) continue;
                for (InterfaceAddress address : network.getInterfaceAddresses()) {
                    if (address.getBroadcast() != null) targets.add(address.getBroadcast());
                }
            }
            for (InetAddress target : targets) {
                try { socket.send(new DatagramPacket(query, query.length, target, PHONE_PRINT_PORT)); }
                catch (IOException error) { Log.d("SkittoBooth", "Discovery broadcast unavailable", error); }
            }
            long end = android.os.SystemClock.elapsedRealtime() + 1500;
            while (android.os.SystemClock.elapsedRealtime() < end) {
                socket.setSoTimeout((int) Math.max(1, end - android.os.SystemClock.elapsedRealtime()));
                byte[] bytes = new byte[64];
                DatagramPacket response = new DatagramPacket(bytes, bytes.length);
                try { socket.receive(response); }
                catch (SocketTimeoutException done) { break; }
                String address = response.getAddress().getHostAddress() + ":" + PHONE_PRINT_PORT;
                if (response.getPort() == PHONE_PRINT_PORT && isPrintAddress(address)
                        && "SKITTO_PRINT_READY_V1".equals(new String(bytes, 0, response.getLength(), StandardCharsets.UTF_8))) {
                    found.add(address);
                }
            }
        } catch (IOException error) {
            Log.d("SkittoBooth", "PC discovery failed", error);
        }
        return found.toArray(new String[0]);
    }

    private void showPairing(String pc, byte[] image) {
        LinearLayout form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        form.setPadding(32, 12, 32, 0);
        EditText address = new EditText(this);
        address.setSingleLine();
        address.setHint("PC address shown on Windows");
        address.setText(pc);
        EditText code = new EditText(this);
        code.setSingleLine();
        code.setInputType(InputType.TYPE_CLASS_NUMBER);
        code.setHint("6-digit code shown on Windows");
        if (pc.isEmpty()) form.addView(address);
        form.addView(code);
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle(pc.isEmpty() ? "Enter PC details" : "Pair with your PC")
                .setMessage(pc.isEmpty() ? "No PC was found automatically. Enter the address and code shown on Windows." : "Enter the code shown on Windows.")
                .setView(form)
                .setPositiveButton("Pair and print", null)
                .setNegativeButton("Cancel", null)
                .setNeutralButton("Android print", (unused, button) -> printOnAndroid(image))
                .create();
        dialog.setOnShowListener(unused -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            String target = address.getText().toString().trim();
            String pin = code.getText().toString().trim();
            if (!isPrintAddress(target)) { address.setError("Enter the address shown on the PC, including :47853."); return; }
            if (!pin.matches("[0-9]{6}")) { code.setError("Enter all six digits."); return; }
            dialog.dismiss();
            submitToPc(target, pin, true, image);
        }));
        dialog.show();
    }

    private void submitToPc(String pc, String credential, boolean pair, byte[] image) {
        if (phonePrintPending) return;
        phonePrintPending = true;
        android.content.SharedPreferences pairing = getSharedPreferences("phone_print", MODE_PRIVATE);
        Toast.makeText(this, "Sending photo sheet…", Toast.LENGTH_SHORT).show();
        new Thread(() -> {
            try {
                String token = pair ? sendToPc(pc, "/pair", credential, new byte[0]).trim() : credential;
                if (!token.matches("[A-Za-z0-9_-]{22}")) throw new IOException("Invalid pairing response.");
                pairing.edit().putString("address", pc).putString("token", token).apply();
                sendToPc(pc, "/print", token, image);
                runOnUiThread(() -> showPrintStatus("Photo sent", "Sent to the Windows print queue."));
            } catch (IOException error) {
                runOnUiThread(() -> {
                    if (isFinishing() || isDestroyed()) return;
                    new AlertDialog.Builder(this)
                            .setTitle("Could not confirm printing")
                            .setMessage(error.getMessage() + "\nCheck the Windows print queue before retrying.")
                            .setNeutralButton("Pair again", (dialog, button) -> findPrintPc(image))
                            .setPositiveButton("OK", null).show();
                });
            } finally {
                runOnUiThread(() -> phonePrintPending = false);
            }
        }, "skitto-phone-print").start();
    }

    private void showPrintStatus(String title, String message) {
        if (!isFinishing() && !isDestroyed()) new AlertDialog.Builder(this)
                .setTitle(title).setMessage(message).setPositiveButton("OK", null).show();
    }

    private static boolean isPrintAddress(String address) {
        if (!address.matches("(?:10|192|172)(?:\\.\\d{1,3}){3}:47853")) return false;
        String[] octets = address.substring(0, address.indexOf(':')).split("\\.");
        for (String octet : octets) if (Integer.parseInt(octet) > 255 || (octet.length() > 1 && octet.startsWith("0"))) return false;
        int first = Integer.parseInt(octets[0]);
        int second = Integer.parseInt(octets[1]);
        return first == 10 || (first == 192 && second == 168) || (first == 172 && second >= 16 && second <= 31);
    }

    private static String sendToPc(String address, String path, String code, byte[] image) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL("http://" + address + path).openConnection(Proxy.NO_PROXY);
        try {
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(5000);
            connection.setReadTimeout(30000);
            connection.setRequestMethod("POST");
            connection.setRequestProperty("Content-Type", "image/jpeg");
            connection.setRequestProperty("X-Skitto-Code", code);
            connection.setDoOutput(true);
            connection.setFixedLengthStreamingMode(image.length);
            try (OutputStream output = connection.getOutputStream()) { output.write(image); }
            int status = connection.getResponseCode();
            try (InputStream response = status == 200 ? connection.getInputStream() : connection.getErrorStream()) {
                byte[] message = new byte[256];
                int size = 0;
                while (response != null && size < message.length) {
                    int count = response.read(message, size, message.length - size);
                    if (count < 0) break;
                    size += count;
                }
                String body = new String(message, 0, size, StandardCharsets.UTF_8);
                if (status != 200) throw new IOException(body.isEmpty() ? "Windows receiver returned HTTP " + status + "." : body);
                return body;
            }
        } finally {
            connection.disconnect();
        }
    }

    private void printOnAndroid(byte[] image) {
                try {
                    PrintManager manager = getSystemService(PrintManager.class);
                    BitmapFactory.Options imageSize = new BitmapFactory.Options();
                    imageSize.inJustDecodeBounds = true;
                    BitmapFactory.decodeByteArray(image, 0, image.length, imageSize);
                    PrintAttributes.MediaSize paper = imageSize.outWidth == 1200 && imageSize.outHeight == 1890
                            ? new PrintAttributes.MediaSize("WE_FOR_US_2R_SHEET", "4 × 6.3 in", 4000, 6300)
                            : new PrintAttributes.MediaSize("WE_FOR_US_4R", "4 × 6 in", 4000, 6000);
                    PrintAttributes attributes = new PrintAttributes.Builder()
                            .setMediaSize(paper)
                            .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                            .setColorMode(PrintAttributes.COLOR_MODE_COLOR)
                            .build();
                    manager.print("We For Us", new SheetPrinter(image), attributes);
                } catch (RuntimeException error) {
                    Toast.makeText(MainActivity.this, "Could not open the Android print dialog.", Toast.LENGTH_LONG).show();
                }
    }

    private void savePhoto(List<Uri> files, String folder, String name, byte[] bytes) throws IOException {
        ContentResolver resolver = getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.Images.Media.DISPLAY_NAME, name);
        values.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
        values.put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/We For Us/" + folder);
        values.put(MediaStore.Images.Media.IS_PENDING, 1);
        Uri file = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
        if (file == null) throw new IOException("Could not create photo");
        files.add(file);
        try (OutputStream output = resolver.openOutputStream(file)) {
            if (output == null) throw new IOException("Could not open photo");
            output.write(bytes);
        }
    }

    private final class SheetPrinter extends PrintDocumentAdapter {
        private final byte[] image;
        private PrintAttributes attributes;

        SheetPrinter(byte[] image) { this.image = image; }

        @Override public void onLayout(PrintAttributes old, PrintAttributes next, CancellationSignal cancel,
                LayoutResultCallback callback, Bundle extras) {
            if (cancel.isCanceled()) { callback.onLayoutCancelled(); return; }
            attributes = next;
            callback.onLayoutFinished(new PrintDocumentInfo.Builder("we-for-us-photo-sheet.pdf")
                    .setContentType(PrintDocumentInfo.CONTENT_TYPE_PHOTO).setPageCount(1).build(), !next.equals(old));
        }

        @Override public void onWrite(PageRange[] pages, ParcelFileDescriptor destination, CancellationSignal cancel,
                WriteResultCallback callback) {
            if (cancel.isCanceled()) { callback.onWriteCancelled(); return; }
            Bitmap bitmap = BitmapFactory.decodeByteArray(image, 0, image.length);
            if (bitmap == null) { callback.onWriteFailed("Invalid print image"); return; }
            // Draw to the physical page. The print service applies the printer's hardware margins.
            PrintAttributes fullPage = new PrintAttributes.Builder()
                    .setMediaSize(attributes.getMediaSize())
                    .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                    .build();
            PrintedPdfDocument pdf = new PrintedPdfDocument(MainActivity.this, fullPage);
            try (FileOutputStream output = new FileOutputStream(destination.getFileDescriptor())) {
                PdfDocument.Page page = pdf.startPage(0);
                int pageWidth = page.getInfo().getPageWidth();
                int pageHeight = page.getInfo().getPageHeight();
                boolean landscape = pageWidth > pageHeight;
                int targetWidth = landscape ? pageHeight : pageWidth;
                int targetHeight = landscape ? pageWidth : pageHeight;
                android.graphics.Canvas canvas = page.getCanvas();
                canvas.translate(pageWidth / 2f, pageHeight / 2f);
                if (landscape) canvas.rotate(90);
                canvas.drawBitmap(bitmap, null,
                        new RectF(-targetWidth / 2f, -targetHeight / 2f, targetWidth / 2f, targetHeight / 2f),
                        new Paint(Paint.FILTER_BITMAP_FLAG));
                pdf.finishPage(page);
                if (cancel.isCanceled()) { callback.onWriteCancelled(); return; }
                pdf.writeTo(output);
                callback.onWriteFinished(new PageRange[] {new PageRange(0, 0)});
            } catch (IOException error) {
                callback.onWriteFailed("Could not write the print document");
            } finally {
                pdf.close();
                bitmap.recycle();
            }
        }
    }
}
