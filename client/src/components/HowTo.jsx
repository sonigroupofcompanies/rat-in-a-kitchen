import React from 'react';
import { Icon, Rich } from '../ui/Icon';

export default function HowTo({ onBack }) {
  return (
    <div className="screen">
      <div className="topbar">
        <button className="btn" onClick={onBack}>← Back</button>
        <h2><Icon n="book" /> How to play</h2>
        <span />
      </div>
      <div className="howto">
        <section className="card">
          <h3><Icon n="target" /> Goal</h3>
          <p>Steal food from the fridge, microwave, cupboards, stove, dinner table, fruit basket, vegetable rack and trash — and carry it back to the <b>nest hole</b> (or any tunnel you dug) before time runs out. Reach the target to clear the night.</p>
          <p>You can steal any time. While the lights are <b>off</b> the human sleeps. When they turn <b>on</b> the human walks around — food delivered while the lights are on is worth <b>1.5× (daring bonus)</b>.</p>
        </section>
        <section className="card">
          <h3>⌨️ Controls</h3>
          <table className="keys">
            <tbody>
              <tr><td>Look around</td><td>Click the game, then move the <b>mouse or touchpad</b> (or drag / two-finger swipe). <kbd>←</kbd>/<kbd>→</kbd> also turn.</td></tr>
              <tr><td>Walk</td><td><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> — towards where you look</td></tr>
              <tr><td>Sprint</td><td><kbd>Shift</kbd> (uses stamina)</td></tr>
              <tr><td>Overhead view</td><td><kbd>V</kbd> toggles — then <kbd>W A S D</kbd> move in map directions</td></tr>
              <tr><td>Grab food (one press) · pick up · help · free a friend · drop</td><td><kbd>E</kbd> / <kbd>Space</kbd> / left click</td></tr>
              <tr><td>Dig tunnel (hold) · enter a hole</td><td><kbd>Q</kbd> / right click</td></tr>
              <tr><td>Teammate orders (room host)</td><td><kbd>1</kbd> Steal · <kbd>2</kbd> Follow me · <kbd>3</kbd> Hide · <kbd>4</kbd> Distract</td></tr>
              <tr><td>Pause</td><td><kbd>Esc</kbd> / <kbd>P</kbd></td></tr>
              <tr><td>Controls in-game · fullscreen</td><td><kbd>H</kbd> · <kbd>F</kbd></td></tr>
            </tbody>
          </table>
        </section>
        <section className="card">
          <h3><Icon n="rat" /> Rat tricks</h3>
          <ul>
            <li><b>Dig</b> through the walls or the floor (hold <kbd>Q</kbd>). Every tunnel connects to your nest, so you can drop food in it.</li>
            <li><b>Tunnels:</b> press <kbd>Q</kbd> at a hole to hide underground, pick an exit with the arrows, then pop out with <kbd>E</kbd>.</li>
            <li><b>Under the table</b> nobody can see you, and the cat can&apos;t follow.</li>
            <li><Icon n="can" /> <b>Knock things over:</b> stand in front of a counter with a mug, tin cans, plates, a jar or a glass and press <kbd>E</kbd>. The crash is loud — it can pull the human away from where you are heading, but it also raises suspicion while they sleep.</li>
            <li><Icon n="climb" /> <b>Climb:</b> press <kbd>C</kbd> under or beside the table to climb a leg, or at a glowing ring to climb the dish towel, power cord or open drawers up onto the counter. Up there you are safe from the cat and traps, and you can knock things over or raid the cupboards from above — but Roger can see you, and he will swat you off if he can reach. Press <kbd>C</kbd> again to jump down.</li>
            <li><Icon n="tooth" /> <b>Gnaw:</b> hold <kbd>G</kbd> next to the wooden rack, pantry, cupboards, or the plastic fruit basket and bin to chew a hideout into them (3 per night). They join your tunnels for hiding, but food can only be delivered to the nest or a tunnel you dug. Gnawing is noisy, and Roger can board a hideout up. Next to a baseboard, <kbd>G</kbd> chews a new tunnel (uses a dig).</li>
            <li><b>Teamwork:</b> two rats steal faster, break <Icon n="lock" /> child-locks quickly, carry heavy food <Icon n="watermelon" /><Icon n="cake" /> at full speed, and pull each other out of glue.</li>
            <li>Play <b>Solo</b> if you like doing things your own way, or <b>Online Squad</b>: share a room code (like RAT753) with up to 3 friends.</li>
          </ul>
        </section>
        <section className="card">
          <h3><Icon n="human" /> The human&apos;s defences</h3>
          <ul>
            <li><Icon n="trap" /> <b>Snap traps</b> catch a rat (you lose a life). Hard to see in the dark!</li>
            <li><Icon n="glue" /> <b>Glue traps</b> stick you in place — mash the arrow keys or get a teammate to free you.</li>
            <li><Icon n="hammer" /> The human <b>plugs tunnels</b> they spot, and sets <b>new traps</b> while awake.</li>
            <li><Icon n="lock" /> <b>Child-locks</b> on cupboards and the fridge.</li>
            <li><Icon n="siren" /> <b>Motion sensors</b> light up and make the human suspicious. Too much noise (fridge, microwave beeps, digging) fills the <b>suspicion</b> meter and wakes the human early.</li>
            <li><Icon n="cat" /> <b>The cat</b> hunts you day and night.</li>
            <li><Icon n="robot" /> <b>The robot vacuum</b> (night 9+) bonks rats silly and eats any food you drop.</li>
            <li>Every level the human stays <b>awake longer</b>, sees further and moves faster.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
