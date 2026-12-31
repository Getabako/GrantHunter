// 画面で使うアイコン（絵文字は使わない。線の SVG）
const P: Record<string, string[]> = {
  search: ["M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z", "M20 20l-3.6-3.6"],
  doc: ["M7 3h7l5 5v13H7z", "M14 3v5h5", "M10 13h6", "M10 17h6"],
  folder: ["M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"],
  shop: ["M4 9l1.5-5h13L20 9", "M4 9v11h16V9", "M4 9c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3", "M10 20v-5h4v5"],
  gear: ["M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z", "M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.5-2-3.4-2.3 1a7.6 7.6 0 0 0-2.6-1.5L14 2.5h-4l-.5 2.6a7.6 7.6 0 0 0-2.6 1.5l-2.3-1-2 3.4 2 1.5a7.6 7.6 0 0 0 0 3l-2 1.5 2 3.4 2.3-1a7.6 7.6 0 0 0 2.6 1.5l.5 2.6h4l.5-2.6a7.6 7.6 0 0 0 2.6-1.5l2.3 1 2-3.4z"],
  check: ["M5 12.5l4.5 4.5L19 7.5"],
  clock: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", "M12 7.5V12l3 2"],
  coin: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", "M8.5 7.5l3.5 5 3.5-5", "M12 12.5V17", "M9 12.5h6", "M9 15h6"],
  pin: ["M12 21s7-6.2 7-11.5a7 7 0 1 0-14 0C5 14.8 12 21 12 21z", "M12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"],
  alert: ["M12 4l9 16H3z", "M12 10v4.5", "M12 17.5v.5"],
  info: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", "M12 11v6", "M12 7.5v.5"],
  right: ["M9 5l7 7-7 7"],
  down: ["M5 9l7 7 7-7"],
  out: ["M14 4h6v6", "M20 4l-9 9", "M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"],
  flag: ["M5 21V4", "M5 4h12l-2 4 2 4H5"],
  redo: ["M20 11a8 8 0 1 0-2.3 5.7", "M20 4v7h-7"],
  eye: ["M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z", "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"],
  x: ["M6 6l12 12", "M18 6L6 18"],
  pen: ["M4 20l1-4L16.5 4.5l3 3L8 19z", "M14 7l3 3"],
  save: ["M5 4h11l3 3v13H5z", "M8 4v5h7V4", "M8 20v-6h8v6"],
  skip: ["M5 5l7 7-7 7", "M13 5l7 7-7 7"],
  list: ["M9 6h11", "M9 12h11", "M9 18h11", "M4.5 6h.5", "M4.5 12h.5", "M4.5 18h.5"],
  plus: ["M12 5v14", "M5 12h14"],
  trash: ["M5 7h14", "M9 7V4h6v3", "M7 7l1 13h8l1-13"],
  spark: ["M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z", "M19 16v4", "M17 18h4"],
};

export function Icon({ name, size = 22 }: { name: string; size?: number }) {
  return (
    <svg className="ico" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {(P[name] ?? P.info).map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}

/** 回る輪（待っている間） */
export function Spinner({ size = 22 }: { size?: number }) {
  return (
    <svg className="ico spin" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
      <path d="M12 3a9 9 0 1 0 9 9" />
    </svg>
  );
}
