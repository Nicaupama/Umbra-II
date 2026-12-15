package org.umbra.ii;
import android.app.ActivityManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.BatteryManager;
import android.os.Build;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.net.*;

@CapacitorPlugin(name = "Umbra")
public class UmbraPlugin extends Plugin {
  private Process proc;
  private File dir() { File d = new File(getContext().getFilesDir(), "models"); d.mkdirs(); return d; }
  private void res(PluginCall c, boolean ok, String k, String v) {
    JSObject o = new JSObject(); o.put("ok", ok); if (k != null) o.put(k, v); c.resolve(o);
  }

  @PluginMethod public void device(PluginCall c) {
    Context x = getContext();
    ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
    ((ActivityManager) x.getSystemService(Context.ACTIVITY_SERVICE)).getMemoryInfo(mi);
    JSObject o = new JSObject();
    o.put("ramGb", Math.round(mi.totalMem / 1073741824.0));
    o.put("cores", Runtime.getRuntime().availableProcessors());
    o.put("model", Build.MANUFACTURER + " " + Build.MODEL);
    o.put("abi", Build.SUPPORTED_ABIS.length > 0 ? Build.SUPPORTED_ABIS[0] : "?");
    o.put("sdk", Build.VERSION.SDK_INT);
    boolean watch = x.getPackageManager().hasSystemFeature("android.hardware.type.watch");
    o.put("type", watch ? "watch" : (x.getResources().getConfiguration().smallestScreenWidthDp >= 600 ? "tablet" : "phone"));
    Intent i = x.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
    JSObject b = new JSObject();
    b.put("present", i != null && i.getBooleanExtra("present", true));
    if (i != null) {
      int sc = Math.max(1, i.getIntExtra("scale", 100)), st = i.getIntExtra("status", 1), tp = i.getIntExtra("temperature", 0);
      b.put("level", i.getIntExtra("level", 0) * 100 / sc);
      b.put("charging", st == 2 || st == 5);
      if (tp > 0) b.put("tempC", tp / 10.0);
      try {
        int hp = ((BatteryManager) x.getSystemService(Context.BATTERY_SERVICE)).getIntProperty(10); // santé % (Android 14+, si fourni)
        if (hp > 0 && hp <= 100) b.put("health", hp);
      } catch (Exception e) {}
    }
    o.put("battery", b); c.resolve(o);
  }

  @PluginMethod public void models(PluginCall c) {
    JSArray a = new JSArray(); File[] fs = dir().listFiles();
    if (fs != null) for (File f : fs) if (f.getName().endsWith(".gguf")) a.put(f.getName());
    JSObject o = new JSObject(); o.put("files", a); c.resolve(o);
  }

  // Lance llama-server (embarqué comme libllama_server.so) depuis le dossier des libs natives.
  @PluginMethod public void start(PluginCall c) {
    try {
      if (proc != null) proc.destroy();
      File exe = new File(getContext().getApplicationInfo().nativeLibraryDir, "libllama_server.so");
      if (!exe.exists()) { res(c, false, "error", "moteur absent de l'APK"); return; }
      int ctx = c.getInt("ctx", 4096);
      java.util.List<String> a = new java.util.ArrayList<>(java.util.Arrays.asList(exe.getPath(), "-m", new File(dir(), c.getString("model")).getPath(),
        "--host", "127.0.0.1", "--port", "8080", "-c", String.valueOf(ctx)));
      int th = c.getInt("threads", 0);
      if (th > 0) { a.add("-t"); a.add(String.valueOf(th)); }
      proc = new ProcessBuilder(a).redirectErrorStream(true).start();
      final Process p = proc;
      final StringBuilder log = new StringBuilder();
      new Thread(() -> { try { byte[] b = new byte[2048]; int n; while ((n = p.getInputStream().read(b)) >= 0) { synchronized (log) { log.append(new String(b, 0, n)); if (log.length() > 1500) log.delete(0, log.length() - 1500); } } } catch (IOException e) {} }).start();
      Thread.sleep(1500);
      if (!p.isAlive()) {
        String t; synchronized (log) { t = log.toString().trim(); }
        res(c, false, "error", "le moteur s'est arrêté (code " + p.exitValue() + ") " + (t.length() > 300 ? t.substring(t.length() - 300) : t));
        return;
      }
      res(c, true, null, null);
    } catch (Exception e) { res(c, false, "error", String.valueOf(e.getMessage())); }
  }

  @PluginMethod public void remove(PluginCall c) {
    try {
      if (proc != null) { proc.destroy(); proc = null; }
      File f = new File(dir(), new File(c.getString("name")).getName());
      if (f.exists()) f.delete();
      res(c, true, null, null);
    } catch (Exception e) { res(c, false, "error", String.valueOf(e.getMessage())); }
  }

  @PluginMethod public void stop(PluginCall c) { if (proc != null) proc.destroy(); c.resolve(); }

  // Téléchargement avec reprise (Range) : relancer continue le fichier .part
  @PluginMethod public void download(PluginCall c) {
    final String url = c.getString("url");
    new Thread(() -> {
      try {
        String name = URLDecoder.decode(url.split("\\?")[0].replaceAll(".*/", ""), "UTF-8");
        if (!name.endsWith(".gguf")) { res(c, false, "error", "URL .gguf attendue"); return; }
        File tmp = new File(dir(), name + ".part"); long have = tmp.exists() ? tmp.length() : 0;
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        if (have > 0) h.setRequestProperty("Range", "bytes=" + have + "-");
        h.connect();
        int code = h.getResponseCode();
        if (code < 200 || code > 299) { res(c, false, "error", (code == 401 || code == 403 || code == 404) ? "lien introuvable ou modèle protégé (HTTP " + code + ")" : "HTTP " + code); return; }
        boolean resumed = code == 206;
        long got = resumed ? have : 0, total = got + Math.max(0, h.getContentLengthLong()), last = 0;
        try (OutputStream o = new FileOutputStream(tmp, resumed); InputStream i = h.getInputStream()) {
          byte[] b = new byte[65536]; int n;
          while ((n = i.read(b)) >= 0) {
            o.write(b, 0, n); got += n;
            if (got - last > 2000000) {
              last = got; JSObject p = new JSObject();
              p.put("name", name); p.put("got", got); p.put("total", total); notifyListeners("progress", p);
            }
          }
        }
        tmp.renameTo(new File(dir(), name)); res(c, true, "name", name);
      } catch (Exception e) { res(c, false, "error", String.valueOf(e.getMessage())); }
    }).start();
  }
}
