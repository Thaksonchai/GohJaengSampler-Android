# Goh-Jaeng Sampler v12 — Auto MIDI + Reduced Transport Buffer

Built from v11 (screen-off recovery). Changes:
- On subsequent app launches, attempt to reconnect automatically once a successful MIDI subscription has occurred.
- Auto retry after GATT disconnection.
- Do not duplicate scan attempts when scanning/connecting/connected.
- Respect explicit Disconnect (auto-reconnect disabled until the user manually connects again).
- Remove BLE createBond call: BLE MIDI does not require pairing for all devices and it may interrupt connection.
- Reduce native AudioTrack requested buffer from 6 to 4 blocks (actual hardware minimum may override).

Do not assume reconnect will work when Android force-stops the app, Bluetooth is off, permissions are revoked, or a manufacturer restricts background scanning.

**NOT verified by compilation on Android SDK or device.** Back up the working v11 APK. Use the entire project ZIP to avoid mixing source revisions.

Test: Connect once manually, leave app, reopen, test MIDI. Test after process restart, Bluetooth off/on, and screen lock. Try rapid START and RESTART; revert buffer to 6 blocks if underruns/crackling.
