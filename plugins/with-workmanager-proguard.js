const fs = require("node:fs/promises");
const path = require("node:path");
const { withDangerousMod } = require("@expo/config-plugins");

const KEEP_RULES = [
  "-keep class * extends androidx.room.RoomDatabase { <init>(); }",
  "-keep class * extends androidx.work.InputMerger { <init>(); }",
];

module.exports = function withWorkManagerProguard(config) {
  return withDangerousMod(config, [
    "android",
    async (config) => {
      const appDirectory = path.join(
        config.modRequest.platformProjectRoot,
        "app"
      );
      const rulesPath = path.join(appDirectory, "proguard-rules.pro");

      await fs.mkdir(appDirectory, { recursive: true });

      let currentRules = "";
      try {
        currentRules = await fs.readFile(rulesPath, "utf8");
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }

      const missingRules = KEEP_RULES.filter(
        (rule) => !currentRules.split(/\r?\n/).includes(rule)
      );

      if (missingRules.length > 0) {
        const separator = currentRules.length > 0 && !currentRules.endsWith("\n") ? "\n" : "";
        await fs.appendFile(
          rulesPath,
          separator +
            "\n# Preserve WorkManager and Room constructors instantiated through reflection.\n" +
            missingRules.join("\n") +
            "\n"
        );
      }

      return config;
    },
  ]);
};
