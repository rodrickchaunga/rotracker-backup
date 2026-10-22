package mwk.rotracker;

import android.app.Activity;
import android.content.DialogInterface;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;

import androidx.core.content.ContextCompat;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.concurrent.Executor;

@CapacitorPlugin(name = "BiometricAuth")
public class BiometricAuthPlugin extends Plugin {

    @PluginMethod
    public void authenticate(PluginCall call) {
        Activity activity = getActivity();

        if (activity == null) {
            call.reject("BIOMETRIC_UNAVAILABLE", "Activity is unavailable.");
            return;
        }

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
            call.reject(
                    "BIOMETRIC_UNAVAILABLE",
                    "Biometric authentication requires Android 9 or newer."
            );
            return;
        }

        Executor executor = ContextCompat.getMainExecutor(activity);

        BiometricPrompt.AuthenticationCallback callback =
                new BiometricPrompt.AuthenticationCallback() {

                    @Override
                    public void onAuthenticationSucceeded(
                            BiometricPrompt.AuthenticationResult result) {
                        call.resolve();
                    }

                    @Override
                    public void onAuthenticationError(
                            int errorCode,
                            CharSequence errString) {

                        call.reject(
                                "BIOMETRIC_ERROR",
                                errString != null
                                        ? errString.toString()
                                        : "Biometric authentication failed."
                        );
                    }

                    @Override
                    public void onAuthenticationFailed() {
                        // Keep the prompt active so the user can retry.
                    }
                };

        try {
            BiometricPrompt prompt = new BiometricPrompt.Builder(activity)
                    .setTitle("Rotracker")
                    .setSubtitle("Unlock Rotracker")
                    .setDescription(
                            "Use your fingerprint or device biometric to unlock."
                    )
                    .setNegativeButton(
                            "Cancel",
                            executor,
                            (DialogInterface dialog, int which) ->
                                    call.reject(
                                            "CANCELLED",
                                            "Biometric authentication cancelled."
                                    )
                    )
                    .build();

            prompt.authenticate(null, executor, callback);

        } catch (Exception e) {
            call.reject(
                    "BIOMETRIC_UNAVAILABLE",
                    e.getMessage() != null
                            ? e.getMessage()
                            : "Unable to start biometric authentication."
            );
        }
    }
}
