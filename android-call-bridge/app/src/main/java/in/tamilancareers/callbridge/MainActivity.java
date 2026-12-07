package in.tamilancareers.callbridge;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

public class MainActivity extends Activity {
    private static final int REQUEST_CALL_PERMISSION = 71;
    private String targetNumber = "";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        readTarget(getIntent());
        render();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        readTarget(intent);
        render();
    }

    private void readTarget(Intent intent) {
        targetNumber = "";
        Uri data = intent == null ? null : intent.getData();
        if (data != null && "tamilancareers-call".equals(data.getScheme())
                && "dial".equals(data.getHost())) {
            String candidate = data.getQueryParameter("number");
            if (candidate != null) {
                String cleaned = candidate.replaceAll("[^0-9+]", "");
                if (cleaned.matches("^\\+[1-9][0-9]{7,14}$")) targetNumber = cleaned;
            }
        }
    }

    private void render() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(36, 48, 36, 36);
        root.setGravity(Gravity.CENTER_HORIZONTAL);
        root.setBackgroundColor(0xFFF3F6FB);

        TextView title = new TextView(this);
        title.setText("TAMILAN CAREERS");
        title.setTextSize(23);
        title.setTextColor(0xFF10264B);
        title.setGravity(Gravity.CENTER);
        root.addView(title, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        TextView subtitle = new TextView(this);
        subtitle.setText("Mobile network call");
        subtitle.setTextSize(17);
        subtitle.setTextColor(0xFF176B9E);
        subtitle.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams subParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        subParams.topMargin = 18;
        root.addView(subtitle, subParams);

        TextView number = new TextView(this);
        number.setText(targetNumber.isEmpty() ? "No valid number received" : targetNumber);
        number.setTextSize(26);
        number.setTextColor(0xFF14213D);
        number.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams numberParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        numberParams.topMargin = 22;
        root.addView(number, numberParams);

        TextView note = new TextView(this);
        note.setText("The call will use your phone's default outgoing SIM. Set Vi as the default SIM in Android SIM settings. The recipient sees the caller ID provided by Vi. This app does not change or spoof caller ID.");
        note.setTextSize(14);
        note.setTextColor(0xFF65738B);
        note.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams noteParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        noteParams.topMargin = 20;
        root.addView(note, noteParams);

        Button call = new Button(this);
        call.setText("Call using Vi SIM");
        call.setEnabled(!targetNumber.isEmpty());
        LinearLayout.LayoutParams callParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        callParams.topMargin = 28;
        root.addView(call, callParams);
        call.setOnClickListener(v -> requestAndCall());

        TextView footer = new TextView(this);
        footer.setText("Your SIM phone number is not read or uploaded by this app.");
        footer.setTextSize(12);
        footer.setTextColor(0xFF65738B);
        footer.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams footerParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        footerParams.topMargin = 24;
        root.addView(footer, footerParams);
        setContentView(root);
    }

    private void requestAndCall() {
        if (targetNumber.isEmpty()) {
            Toast.makeText(this, "Invalid phone number.", Toast.LENGTH_SHORT).show();
            return;
        }
        if (checkSelfPermission(Manifest.permission.CALL_PHONE) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.CALL_PHONE}, REQUEST_CALL_PERMISSION);
            return;
        }
        placeCall();
    }

    private void placeCall() {
        try {
            startActivity(new Intent(Intent.ACTION_CALL, Uri.parse("tel:" + targetNumber)));
        } catch (SecurityException ex) {
            Toast.makeText(this, "Call permission is required.", Toast.LENGTH_LONG).show();
        } catch (Exception ex) {
            Toast.makeText(this, "Could not start the mobile call.", Toast.LENGTH_LONG).show();
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQUEST_CALL_PERMISSION && grantResults.length > 0
                && grantResults[0] == PackageManager.PERMISSION_GRANTED) placeCall();
        else if (requestCode == REQUEST_CALL_PERMISSION)
            Toast.makeText(this, "Call permission was not granted.", Toast.LENGTH_LONG).show();
    }
}
