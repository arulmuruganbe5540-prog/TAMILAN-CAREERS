# TAMILAN CAREERS Android Call Bridge (Vi SIM)

This companion Android project starts an ordinary carrier call from the handset's selected outgoing SIM. It is designed for a Vi SIM and does not use a paid voice API.

## What it does
- Accepts a destination number from the website through the tamilancareers-call://dial?number=%2B91... app link.
- Validates the destination as an international-format number.
- Requests Android CALL_PHONE permission only after the user taps the call button.
- Starts the carrier call with Android ACTION_CALL; the normal Android in-call screen still appears.
- Uses the phone's default outgoing SIM. Set Vi as the default voice SIM in Android Settings > SIM cards / Mobile network.
- Does not read, store, upload, or replace the SIM phone number. Caller ID is controlled by Vi and the account's caller-ID settings.

## Important limitations
- This is not browser audio calling. Call audio and call controls are handled by Android's phone / telecom system.
- The website cannot force a Vi SIM if another SIM is selected as the default outgoing SIM.
- The recipient normally sees the outgoing number provisioned by Vi, subject to Vi network settings and caller-ID restrictions.
- The app cannot display an arbitrary number as caller ID. No caller-ID spoofing is implemented.
- Carrier call charges and plan limits still apply. Use only within the voice benefits of the active Vi plan.
- A separate Android app installation is required. The static website cannot directly access SIM calling APIs.

## Build
Open this folder in Android Studio with JDK 17 and Android SDK 35, then build the debug APK. The GitHub Actions workflow builds the APK and stores it as an artifact for testing.

## Website integration
After the Android app is built and installed, the website can open:
tamilancareers-call://dial?number=%2B919876543210

Do not enable the custom app link on the live website until the APK is built and tested on the target Android phone. If the app is not installed, the custom link will not work.
