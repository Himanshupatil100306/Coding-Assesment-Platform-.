import React from "react";
import "./LeaderboardPodium.css";

// Display order on screen: 2nd on the left, 1st in the middle, 3rd on the right.
const PLACES = [2, 1, 3];

export default function LeaderboardPodium({ rows = [], pointsLabel }) {
  // Only coders who have earned points get a place on the podium.
  const top = rows.filter((row) => row.points > 0).slice(0, 3);

  if (top.length === 0) return null;

  return (
    <div className="cz-podium">
      {PLACES.map((place) => {
        const row = top[place - 1];
        return (
          <div key={place} className={`cz-podium-col place-${place} ${row ? "" : "empty"}`}>
            {place === 1 && <div className="cz-podium-crown" aria-hidden="true">♛</div>}
            <div className="cz-podium-avatar">{row ? row.name?.charAt(0).toUpperCase() : "?"}</div>
            <div className="cz-podium-name" title={row?.name}>{row ? row.name : "—"}</div>
            <div className="cz-podium-points">{row ? `${row.points} ${pointsLabel}` : "—"}</div>
            <div className="cz-podium-bar">{String(place).padStart(2, "0")}</div>
          </div>
        );
      })}
    </div>
  );
}
