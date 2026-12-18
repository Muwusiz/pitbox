/**
 * Lets Pitbox open where it was after iOS closes it in the background, but not
 * after it's swiped away. iOS keeps a scene's restoration activity when it
 * closes the app itself and drops it when the app is swiped away, so a start
 * without one deletes the saved place before the app's code runs.
 * The file names must match src/lib/place-store.ts.
 */
const fs = require('fs');
const path = require('path');
const { withDangerousMod, withInfoPlist } = require('expo/config-plugins');

const ACTIVITY = 'com.muwusiz.pitbox.place';
const TEMPLATE_BODY = '  // Extension point for config plugins.\n';

const BODY = `  // Pitbox opens where it was only when iOS closed it, not when it was swiped away.
  override func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    if session.stateRestorationActivity == nil {
      let documents = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
      for name in ["place.json", "place-test.json"] {
        try? FileManager.default.removeItem(at: documents.appendingPathComponent(name))
      }
    }
    super.scene(scene, willConnectTo: session, options: connectionOptions)
  }

  @objc(stateRestorationActivityForScene:)
  func stateRestorationActivity(for scene: UIScene) -> NSUserActivity? {
    return NSUserActivity(activityType: "${ACTIVITY}")
  }
`;

module.exports = function withKeepPlace(config) {
  config = withInfoPlist(config, (config) => {
    const types = config.modResults.NSUserActivityTypes ?? [];

    if (!types.includes(ACTIVITY)) {
      config.modResults.NSUserActivityTypes = [...types, ACTIVITY];
    }

    return config;
  });

  return withDangerousMod(config, [
    'ios',
    (config) => {
      const file = path.join(
        config.modRequest.platformProjectRoot,
        config.modRequest.projectName,
        'SceneDelegate.swift'
      );
      let source = fs.readFileSync(file, 'utf8');

      if (!source.includes(ACTIVITY)) {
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
