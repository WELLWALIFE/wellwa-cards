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

/** Audio tags the owner can drop into the text for an ElevenLabs voice (29 Dec 2026): the voice follows them, nobody
 *  hears them, subtitles and pictures never see them. `tag` is what goes into the text. Gemini voices ignore them. */
export const AUDIO_TAGS: { tag: string; hi: string; en: string }[] = [
  { tag: '<break time="0.7s" />', hi: "ठहराव", en: "Pause" },
  { tag: '<break time="1.5s" />', hi: "लंबा ठहराव", en: "Long pause" },
  { tag: "[thoughtful]", hi: "सोचते हुए", en: "Thoughtful" },
  { tag: "[excited]", hi: "जोश में", en: "Excited" },
  { tag: "[emotional]", hi: "भावुक", en: "Emotional" },
  { tag: "[serious]", hi: "गंभीर", en: "Serious" },
  { tag: "[curious]", hi: "उत्सुक", en: "Curious" },
  { tag: "[whispers]", hi: "फुसफुसाकर", en: "Whisper" },
  { tag: "[sighs]", hi: "आह", en: "Sigh" },
];
