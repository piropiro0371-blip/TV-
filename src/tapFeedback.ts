import { type AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** 操作音の大きさ（0〜1）。控えめにしておく */
const VOLUME = 0.55;
/** 連打しても音が途切れないように、順番に使い回す数 */
const POOL_SIZE = 3;

let players: AudioPlayer[] | null = null;
let next = 0;

/** 最初のタップから遅れずに鳴るよう、起動時に準備する */
export function prepareTapFeedback() {
  if (players) return;
  try {
    // 消音モードでは鳴らさず、再生中の音楽なども止めない
    setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
    players = Array.from({ length: POOL_SIZE }, () => {
      const p = createAudioPlayer(require('../assets/sounds/tap.wav'));
      p.volume = VOLUME;
      return p;
    });
  } catch {
    players = [];
  }
}

/** タップできたことを、小さな音と振動で知らせる（Light は実機で感じられなかったため Heavy）。失敗しても操作は止めない */
export function tapFeedback() {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
  prepareTapFeedback();
  if (!players?.length) return;
  try {
    const p = players[next];
    next = (next + 1) % players.length;
    p.seekTo(0).catch(() => {});
    p.play();
  } catch {
    // 音が鳴らなくても操作は続ける
  }
}
