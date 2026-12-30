// The side of iPhone Duo that holds its camera and its status bar. The places
// are measured on Apple's diagrams and on a recording of iOS 27.1.
export const ring =
  '<svg class="ap-ring" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-linecap="round">' +
  // The battery goes round the Wi-Fi mark, with the cellular dots in its gap.
  '<path d="M6.1 29.6A18 18 0 1 1 33.9 29.6" stroke-width="2.9"/>' +
  '<path d="M12.2 17.4a11.4 11.4 0 0 1 15.6 0M15.2 20.9a7 7 0 0 1 9.6 0" stroke-width="2.5"/>' +
  '<path d="M18 24q2-1.6 4 0l-2 2Z" stroke-width="1.2" fill="currentColor"/>' +
  [10.4, 16.6, 23.4, 29.6]
    .map(
      (x, i) =>
        `<circle cx="${x}" cy="${i % 3 ? 38 : 35.2}" r="1.7" stroke="none" fill="currentColor" opacity=".45"/>`,
    )
    .join('') +
  '</svg>';

export const railStyle = `
.ap-ring{display:none}
html[data-cutout=hidden] .ap-island{visibility:hidden}
html[data-rail][data-cutout=camera] .ap-island{visibility:visible}
html[data-rail] .ap-status{display:block;position:fixed;top:0;left:auto;right:0;width:96px;height:180px;padding:0;pointer-events:none}
html[data-rail] .ap-battery{display:none}
html[data-rail] .ap-island{position:absolute;right:29.5px;top:29.5px;width:37px;height:37px;border-radius:50%;background:#000}
html[data-rail] .ap-status .ap-clock{display:block;position:absolute;right:8px;width:80px;top:81px;padding:0;text-align:center;font-weight:600;font-size:15.5px;line-height:22px}
html[data-rail] .ap-ring{display:block;position:absolute;right:28px;top:110px;width:40px;height:40px}
html[data-rail][data-cutout=hidden] .ap-status .ap-clock{top:29px}
html[data-rail][data-cutout=hidden] .ap-ring{top:57px}
html[data-rail=turned] .ap-status{top:auto;bottom:0;height:96px}
html[data-rail=turned] .ap-island{top:auto;bottom:28.5px}
html[data-rail=turned] .ap-status :is(.ap-clock,.ap-ring){display:none}
`;

export function addRailStyle() {
  const style = document.createElement('style');
  style.textContent = railStyle;
  document.head.append(style);
}
