# Pitbox UI style rules

The goal is a minimal, native-feeling iPhone app with nothing decorative. When in doubt, leave it out.

These rules adapt the principles of [unslop](https://github.com/heydamir/unslop) (Damir Sokolovsky, CC BY 4.0), which was written for web UI, to an iOS app. The rest follows Apple's Human Interface Guidelines.

## 1. Look like iOS, not a website
- Use the system font (San Francisco) at Apple's text styles: Large Title, Title, Headline, Body, Subheadline, Footnote. Support Dynamic Type.
- Use native building blocks: navigation bar with a large title (the car screen draws its own in the form, so the speed fits beside it), grouped inset lists, native switches, pickers and action sheets, swipe actions on list rows.
- **Dark mode only.** The app always uses iOS's dark appearance, whatever the phone is set to. There is no light mode. Use system colors (background, secondary background, label, secondary label, separator), which resolve to Apple's dark values.
- Respect safe areas. Tap targets are at least 44×44 pt.
- Target iOS 26 and Apple's Liquid Glass design (section 11).

## 2. Spacing
- Everything sits on a 4 pt grid (4, 8, 12, 16, 24, 32).
- The same kind of thing always gets the same size and spacing.
- Spacing inside a group is tighter than spacing between groups.

## 3. Color
- Neutral system surfaces, plus one accent color for interactive elements and selected states.
- No gradients, gradient text, glows, colored shadows, blurred blobs or decorative backgrounds. The system's own Liquid Glass material is the one exception, used only as section 11 says.
- Color carries meaning only: the accent for actions, red for destructive actions.

## 4. Icons
- One icon set: SF Symbols, at one weight and size per context.
- Icons only where they help you scan or act, never as decoration next to every label.
- No emoji in the UI.

## 5. Type
- Regular, medium and semibold weights only. No heavy or ultra-light text.
- Sentence case everywhere ("Pinion", "Top speed", "Add car"), no all-caps labels.
- Numbers use tabular (fixed-width) digits so stats line up: `fontVariant: ['tabular-nums']`.
- Units are shown next to values in secondary color ("17 T", "2200 kV", "54.2 mph").

## 6. Copy
- Short, plain labels. Buttons are a verb plus an object: "Add car", "Add photo", "Export data".
- No exclamation marks, no greetings, no hype words ("powerful", "seamless", "supercharge"), no cute empty-state jokes.
- Empty states say what goes there and offer one action: "No cars yet" + "Add car".
- No made-up numbers or claims anywhere in the app.
- No trailing periods on labels and buttons. Placeholders are one word where possible ("Search", not "Search anything...").
- Changes always say what they compare against ("+3 mph vs last run", not "+3 mph!").

### Public text outside the app
The same rules (from unslop's copy signs) apply to everything other people read: release notes, the SideStore source descriptions, repo READMEs and descriptions, and commit messages in the public repos.
- Say what changed or what the thing does, in plain words a friend who races RC cars would follow. "Adds cars, photos and gearing", not "Supercharge your garage".
- No emoji, no badges like "New" or "Beta", no exclamation marks, no hype words (seamless, unlock, powerful, magic, revolutionize, game-changing, effortless).
- No filler or padding: no "In this release, we're excited to...", no "simply", no restating the heading.
- Release notes: a short list of what changed that someone would notice, or one line if it's only fixes. Mention anything they need to do.
- Numbers and claims must be real and checkable.

## 7. Layout
- Data first. The car screen is a list of sections with label-value rows, like the iOS Settings app.
- Empty fields don't show as a wall of blanks. The car screen shows only filled values. One glass Edit button at the bottom right shows the empty ones in place, in every section at once.
- No cards inside cards, no badges or pills unless they carry information.
- Calculated values (gear ratio, top speed) look the same as entered values, marked only with a small secondary label such as "calculated".
- Edit in place when you can. If a value doesn't need a sheet or menu to change, its controls sit in its row: a − / + stepper for counts that move in small steps (cell count, pinion, spur), a toggle for on/off, an inline picker for a few fixed choices. Text and numbers are typed in the row itself, at the trailing edge, and saved when the keyboard closes; emptying the row clears the value, and an invalid one goes back to what it was. Swiping a row also clears it. Sheets are for picking from a list and for forms with several fields.

## 8. Details
- One corner radius family (system list insets); no custom borders around everything.
- Separators come from the native list, not from added lines.
- Destructive actions confirm with a native action sheet and can be undone through revision history.

## 9. Motion
- Only native transitions: navigation push and pop, sheet present, list row insert and delete.
- No bouncing, looping, pulsing or decorative animation.
- Respect Reduce Motion.

## 10. Where visual richness goes
- The car photo is the only "picture" in the app: shown large at the top of a car's screen and on each card in the garage list.
- Everything else stays plain so the photos and the numbers stand out.

## 11. Liquid Glass: Apple's real material only
The app requires iOS 26. Every glass surface must be Apple's own Liquid Glass rendered by UIKit or SwiftUI, so it refracts, reacts to touch, and adapts to what's behind it exactly like Apple's apps in dark mode. A screen passes only if it is indistinguishable from a first-party app.

**Where glass goes:** only the navigation layer that floats over content: tab bar, navigation bar and its buttons, toolbars, search field, sheets and menus. Content (the garage list, car sections, values, photos) is never on glass.

**Allowed, because they are the real native components:**
| Need | Use | Why it's real |
|---|---|---|
| Tabs | Expo Router native tabs (`NativeTabs`) | Is a `UITabBarController` |
| Screens and nav bar | Native stack (`react-native-screens`) with large titles and native header buttons | Is a `UINavigationController` |
| Sheets | Native form sheets (`presentation: 'formSheet'`) with detents | Is a native sheet |
| Lists and forms | SwiftUI `Form`/`List`/`Toggle`/`Picker`/`Menu` through `@expo/ui` | Are SwiftUI views |
| Custom floating button | `expo-glass-effect` `GlassView` / `GlassContainer` | Wraps Apple's `UIGlassEffect` |
| Context and pull-down menus | Native menus (SwiftUI `Menu` / native context menu) | Are native menus |

**Banned, because it's imitation glass:**
- JavaScript-drawn tab bars or headers (for example the default `@react-navigation/bottom-tabs` bar).
- `expo-blur` `BlurView`, `backdrop-filter`, or semi-transparent views pretending to be glass.
- Custom-drawn switches, segmented controls, pickers, buttons or menus where a native one exists.
- Gradients, highlights, borders or shadows added to look glassy.
- Glass cards, glass list rows, glass panels behind text.
- Stacking glass on glass.

**Rules for the few custom glass controls:**
- Group neighbouring glass buttons in one `GlassContainer` so they merge and morph like Apple's.
- Untinted by default. Only the one primary action may use the accent tint.
- Labels and icons on glass are SF Symbols and system text; let the system handle their contrast.

**Accessibility:** with Reduce Transparency or Increase Contrast on, native glass becomes solid on its own. Custom glass must check the same settings and do the same.

**How we verify:** every screen is checked on a real iPhone on iOS 26, side by side with Apple's own apps (Settings, Music, Files) in dark mode, and with Reduce Transparency on. If anything looks different from Apple's version, it fails. Library support is confirmed against the current Expo SDK when the project is set up; if a native component isn't available yet, we write a small native Swift module rather than fake it.

## Review checklist for every screen
- [ ] System font and text styles, Dynamic Type works
- [ ] Spacing on the 4 pt grid, equal things equal
- [ ] One accent color, no gradients, glows or shadows for decoration
- [ ] SF Symbols only, no emoji
- [ ] Sentence case, no exclamation marks, hype words or trailing periods on labels
- [ ] Numbers use tabular digits with units in secondary color
- [ ] Empty fields hidden, not shown as blanks
- [ ] Dark appearance everywhere, including sheets, menus and pickers
- [ ] Only native motion
- [ ] All glass is native (no blur views, no JS-drawn bars); glass only on the navigation layer, never on content
- [ ] Matches Apple's own apps side by side on a real iOS 26 iPhone, in dark mode and with Reduce Transparency
