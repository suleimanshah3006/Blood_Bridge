const PATHS = {
  like: "M7 10v11H3V10zm0 0l5-8c2 0 3 1 2 5l-1 3h6a2 2 0 0 1 2 2.4l-1.7 7A2 2 0 0 1 17.3 21H7",
  comment: "M21 12a9 8 0 0 1-13 7l-5 2 1.5-5A8 8 0 1 1 21 12z",
  share: "M14 4l7 7-7 7v-4c-6 0-9 2-11 6 0-7 4-11 11-12z",
  home: "M3 11l9-8 9 8M5 9.5V21h14V9.5",
  blood: "M12 3s6 7 6 11.5a6 6 0 0 1-12 0C6 10 12 3 12 3z",
  messages: "M4 4h16v13H9l-5 4z",
  alerts: "M6 17v-6a6 6 0 0 1 12 0v6M4 17h16M10 20.5h4",
  dashboard: "M5 20v-8M12 20V4M19 20v-11",
  profile: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6",
  saved: "M6 3h12v18l-6-4-6 4z",
  stories: "M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zm0 0v14",
  donor: "M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11z",
  news: "M4 4h16v16H4zM8 8h8M8 12h8M8 16h5",
  settings: "M4 7h16M4 17h16M9 4v6M15 14v6",
};
export const icon = (name) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;
