const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const FONT_DIR = path.join(__dirname, "..", "assets", "fonts");

function buildConf(cacheDir) {
  return `<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd">
<fontconfig>
  <dir>${FONT_DIR}</dir>
  <cachedir>${cacheDir}</cachedir>
  <match target="pattern">
    <test qual="any" name="family"><string>Arial</string></test>
    <edit name="family" mode="assign" binding="same"><string>DejaVu Sans</string></edit>
  </match>
  <alias>
    <family>sans-serif</family>
    <prefer><family>DejaVu Sans</family></prefer>
  </alias>
  <alias>
    <family>sans</family>
    <prefer><family>DejaVu Sans</family></prefer>
  </alias>
</fontconfig>
`;
}

module.exports = function setupFonts() {
  try {
    if (process.platform === "win32") {
      console.log("Fonts: windows, системные шрифты используются");
      return false;
    }

    const dirExists = fs.existsSync(FONT_DIR);
    console.log(`Fonts: dir=${FONT_DIR} exists=${dirExists}`);

    if (!dirExists) {
      return false;
    }

    let fontFiles = [];
    try {
      fontFiles = fs.readdirSync(FONT_DIR).filter((name) => name.toLowerCase().endsWith(".ttf"));
    } catch (error) {
      console.log(`Fonts: readdir failed: ${error.message}`);
    }
    console.log(`Fonts: ttf=${fontFiles.join(",") || "нет"}`);

    const cacheDir = path.join(os.tmpdir(), "ayame-fontconfig-cache");
    fs.mkdirSync(cacheDir, { recursive: true });

    const confPath = path.join(os.tmpdir(), "ayame-fonts.conf");
    fs.writeFileSync(confPath, buildConf(cacheDir), "utf8");
    console.log(`Fonts: conf=${confPath} exists=${fs.existsSync(confPath)}`);

    process.env.FONTCONFIG_FILE = confPath;
    process.env.FONTCONFIG_PATH = path.dirname(confPath);
    process.env.AYAME_FONTS_READY = "1";
    return true;
  } catch (error) {
    console.log(`Fonts: setup skipped: ${error.message}`);
    return false;
  }
};
