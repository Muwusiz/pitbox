/**
 * Lets Pitbox open where it was after iOS closes it in the background, but not
 * after it's swiped away. Two things tell them apart:
 * - Swiped away while open: the app is told it's ending, so it leaves a mark.
 * - Swiped away while asleep: it isn't told, but iOS gives it a new scene
 *   session next time. After iOS closes it itself, the session stays the same.
 * Either way the next start deletes the saved place before the app's code runs.
 * iOS's own restoration activity isn't used: on iOS 27 it's saved but often
 * missing at the next start.
 * The file names must match src/lib/place-store.ts.
 */
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const MARK = 'placeSession';
const TEMPLATE_BODY = '  // Extension point for config plugins.\n';

const BODY = `  // Pitbox opens where it was only when iOS closed it, not when it was swiped away.
  private var enteredBackground = Date.distantPast

  override func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    let defaults = UserDefaults.standard
    let sameSession = defaults.string(forKey: "placeSession") == session.persistentIdentifier
    if !sameSession || defaults.bool(forKey: "placeSwipedAway") {
      let documents = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
      for name in ["place.json", "place-test.json"] {
        try? FileManager.default.removeItem(at: documents.appendingPathComponent(name))
      }
    }
    defaults.set(session.persistentIdentifier, forKey: "placeSession")
    defaults.removeObject(forKey: "placeSwipedAway")
    watchForSwipeAway(scene)
    super.scene(scene, willConnectTo: session, options: connectionOptions)
  }

  private func watchForSwipeAway(_ scene: UIScene) {
    let center = NotificationCenter.default
    center.addObserver(forName: UIApplication.willTerminateNotification, object: nil, queue: nil) { _ in
      UserDefaults.standard.set(true, forKey: "placeSwipedAway")
    }
    center.addObserver(forName: UIScene.didEnterBackgroundNotification, object: scene, queue: nil) { [weak self] _ in
      self?.enteredBackground = Date()
    }
    // iOS can also drop a scene to free memory, but not in the moment it leaves the screen.
    center.addObserver(forName: UIScene.didDisconnectNotification, object: scene, queue: nil) { [weak self] _ in
      if let self, Date().timeIntervalSince(self.enteredBackground) < 2 {
        UserDefaults.standard.set(true, forKey: "placeSwipedAway")
      }
    }
  }
`;

module.exports = function withKeepPlace(config) {
  return withDangerousMod(config, [
    'ios',
    (config) => {
      const file = path.join(
        config.modRequest.platformProjectRoot,
        config.modRequest.projectName,
        'SceneDelegate.swift'
      );
      let source = fs.readFileSync(file, 'utf8');

      if (!source.includes(MARK)) {
        if (!source.includes(TEMPLATE_BODY)) {
          throw new Error(`keep-place: SceneDelegate.swift has changed, update plugins/keep-place.js`);
        }

        source = source.replace(TEMPLATE_BODY, BODY);

        if (!/^import UIKit$/m.test(source)) {
          source = `import UIKit\n${source}`;
        }

        fs.writeFileSync(file, source);
      }

      return config;
    },
  ]);
};
