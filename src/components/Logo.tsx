// Logo LubSport. Pliki w public/brand/ (źródło: 3 warianty od zespołu).
//   mark          znak z obrysem, na jasne tło (nagłówki strony, strona startowa)
//   wordmark-dark znak + napis „LubSport”, na ciemne tło (panele dyrektora i operatora, kłódka)
import Image from "next/image";

const SRC = {
  mark: { src: "/brand/logo-mark.png", w: 365, h: 180 },
  "wordmark-dark": { src: "/brand/logo-wordmark-dark.png", w: 834, h: 120 },
} as const;

export function Logo({
  variant = "mark",
  height = 32,
  className,
  priority,
}: {
  variant?: keyof typeof SRC;
  height?: number;
  className?: string;
  priority?: boolean;
}) {
  const { src, w, h } = SRC[variant];
  // Puste alt: obok zawsze stoi nazwa (tekst albo aria-label linku), więc czytnik ekranu nie powtarza jej dwa razy.
  return <Image src={src} alt="" width={Math.round((w / h) * height)} height={height} className={className} priority={priority} />;
}
