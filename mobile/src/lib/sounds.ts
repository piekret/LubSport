// Dźwięki pinpadu bez opóźnień i bez gubienia kliknięć.
// Wcześniej był jeden odtwarzacz na klawisz: przy szybkim wpisywaniu `seekTo(0)` (asynchroniczne) nie zdążyło
// przewinąć przed `play()`, więc część kliknięć ginęła, a iOS po każdym krótkim dźwięku zamykał sesję audio
// i następny startował z opóźnieniem. Teraz:
//   - kilka odtwarzaczy na zmianę (szybkie kliknięcia mogą się nakładać),
//   - każdy przewija się zaraz po końcu dźwięku, więc przy kliknięciu wystarcza samo `play()`,
//   - sesja audio zostaje aktywna (keepAudioSessionActive) i gra też przy przełączniku wyciszenia.
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer, type AudioSource } from "expo-audio";
import { useEffect, useRef } from "react";

function makePlayer(source: AudioSource): AudioPlayer {
  const p = createAudioPlayer(source, { keepAudioSessionActive: true });
  p.addListener("playbackStatusUpdate", (s) => {
    if (s.didJustFinish) p.seekTo(0).catch(() => {});
  });
  return p;
}

function playNow(p: AudioPlayer) {
  try {
    if (p.currentTime > 0.005) {
      // Nie zdążył się przewinąć (np. przerwany): przewiń i zagraj.
      p.seekTo(0).then(() => p.play(), () => p.play());
    } else {
      p.play();
    }
  } catch {
    // brak dźwięku nie psuje demo
  }
}

/** Pula `voices` odtwarzaczy jednego dźwięku. Zwraca funkcję, która gra najbliższy wolny. */
export function useSound(source: AudioSource, voices = 1): () => void {
  const pool = useRef<AudioPlayer[]>([]);
  const next = useRef(0);

  useEffect(() => {
    const players = Array.from({ length: voices }, () => makePlayer(source));
    pool.current = players;
    return () => {
      pool.current = [];
      for (const p of players) {
        try {
          p.remove();
        } catch {
          // już zwolniony
        }
      }
    };
    // Źródło to stały `require(...)`, więc tworzymy odtwarzacze raz.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return () => {
    const players = pool.current;
    if (players.length === 0) return;
    // Najpierw wolny odtwarzacz, a gdy wszystkie grają, kolejny po kolei.
    const free = players.find((p) => !p.playing);
    const p = free ?? players[next.current++ % players.length];
    playNow(p);
  };
}

/** Raz na start aplikacji pinpadu: graj mimo przełącznika wyciszenia i nie wyciszaj innych dźwięków. */
export function useLockAudioMode() {
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, interruptionMode: "mixWithOthers" }).catch(() => {});
  }, []);
}
