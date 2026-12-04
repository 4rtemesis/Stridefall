const { mkdir, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const extractionRules = `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <cloud-backup>
    <exclude domain="file" path="SQLite/" />
  </cloud-backup>
  <device-transfer>
    <exclude domain="file" path="SQLite/" />
  </device-transfer>
</data-extraction-rules>
`;

module.exports = function withLocalStepData(config) {
  config = withAndroidManifest(config, (config) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(config.modResults);
    app.$['android:dataExtractionRules'] = '@xml/stridefall_data_extraction_rules';
    return config;
  });
  return withDangerousMod(config, ['android', async (config) => {
    const directory = path.join(config.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'xml');
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, 'stridefall_data_extraction_rules.xml'), extractionRules);
    return config;
  }]);
};
