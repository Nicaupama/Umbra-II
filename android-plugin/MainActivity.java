package org.umbra.ii;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
public class MainActivity extends BridgeActivity {
  @Override public void onCreate(Bundle s) { registerPlugin(UmbraPlugin.class); super.onCreate(s); }
}
