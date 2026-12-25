// The ElevenLabs voices of the reel (owner, 25 Dec 2026: "11 lab ki voice use kijiye"). Keys start with "el-" and are known
// only to the reel; the voice ids sit beside the engine in bridge/eleven.mjs. A sample of each is at /voices/<key>.mp3.
export const EL_VOICES: { key: string; hi: string; en: string }[] = [
  { key: "el-anika", hi: "अनिका · महिला · मीठी", en: "Anika · woman · warm" },
  { key: "el-raju", hi: "राजू · पुरुष · अपनापन", en: "Raju · man · friendly" },
  { key: "el-riya", hi: "रिया · महिला · साफ़", en: "Riya · woman · clear" },
  { key: "el-viraj", hi: "विराज · पुरुष · जोशीला", en: "Viraj · man · lively" },
  { key: "el-monika", hi: "मोनिका · महिला · शांत", en: "Monika · woman · calm" },
  { key: "el-ranga", hi: "रंगा · पुरुष · भारी", en: "Ranga · man · deep" },
];
export const EL_KEYS = EL_VOICES.map((v) => v.key);
