/* ============================================================
   Pokémon Memory Game — index.js
   COMP 2537 Web Development 2 — Assignment 3
   ============================================================ */

/* ── Difficulty settings ───────────────────────────────────── */
const DIFFICULTIES = {
  easy:   { pairs: 3,  time: 60  },
  medium: { pairs: 6,  time: 90  },
  hard:   { pairs: 10, time: 120 },
};

/* ── Game state ────────────────────────────────────────────── */
let currentDifficulty = "easy";
let totalPairs        = 0;
let matchedPairs      = 0;
let clicks            = 0;
let firstCard         = null;
let secondCard        = null;
let lockBoard         = false;
let gameActive        = false;
let timerInterval     = null;
let timeRemaining     = 0;
let powerupUsed       = false;

/* ── DOM refs ──────────────────────────────────────────────── */
const gameGrid        = document.getElementById("game_grid");
const startBtn        = document.getElementById("startBtn");
const resetBtn        = document.getElementById("resetBtn");
const powerupBtn      = document.getElementById("powerupBtn");
const themeToggle     = document.getElementById("themeToggle");
const timerDisplay    = document.getElementById("timerDisplay");
const clicksDisplay   = document.getElementById("clicksDisplay");
const matchedDisplay  = document.getElementById("matchedDisplay");
const remainingDisplay= document.getElementById("remainingDisplay");
const totalDisplay    = document.getElementById("totalDisplay");
const overlay         = document.getElementById("overlay");
const overlayIcon     = document.getElementById("overlayIcon");
const overlayTitle    = document.getElementById("overlayTitle");
const overlayMsg      = document.getElementById("overlayMsg");
const overlayPlayAgain= document.getElementById("overlayPlayAgain");
const loadingScreen   = document.getElementById("loadingScreen");
const startPrompt     = document.getElementById("startPrompt");

/* ── Theme toggle ──────────────────────────────────────────── */
themeToggle.addEventListener("click", () => {
  const html = document.documentElement;
  const isDark = html.getAttribute("data-theme") === "dark";
  html.setAttribute("data-theme", isDark ? "light" : "dark");
  themeToggle.textContent = isDark ? "🌙" : "☀️";
});

/* ── Difficulty buttons ────────────────────────────────────── */
document.querySelectorAll(".diff-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".diff-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    currentDifficulty = btn.dataset.diff;
  });
});

/* ── Start button ──────────────────────────────────────────── */
startBtn.addEventListener("click", startGame);

/* ── Reset button ──────────────────────────────────────────── */
resetBtn.addEventListener("click", () => {
  if (!gameActive) return;
  startGame();
});

/* ── Power-up button ───────────────────────────────────────── */
powerupBtn.addEventListener("click", triggerPeek);

/* ── Play Again (overlay) ──────────────────────────────────── */
overlayPlayAgain.addEventListener("click", () => {
  overlay.hidden = true;
  startGame();
});

/* ──────────────────────────────────────────────────────────── */
/*  CORE GAME FUNCTIONS                                         */
/* ──────────────────────────────────────────────────────────── */

async function startGame() {
  /* Reset state */
  clearInterval(timerInterval);
  gameActive    = false;
  lockBoard     = true;
  firstCard     = null;
  secondCard    = null;
  clicks        = 0;
  matchedPairs  = 0;
  powerupUsed   = false;

  const cfg = DIFFICULTIES[currentDifficulty];
  totalPairs    = cfg.pairs;
  timeRemaining = cfg.time;

  /* UI reset */
  overlay.hidden   = true;
  startPrompt.classList.add("hidden");
  gameGrid.innerHTML = "";
  updateStatus();

  resetBtn.disabled    = false;
  powerupBtn.disabled  = true;
  powerupBtn.textContent = "⚡ Peek";

  /* Load Pokémon */
  loadingScreen.hidden = false;
  let pokemons;
  try {
    pokemons = await fetchRandomPokemon(totalPairs);
  } catch (err) {
    loadingScreen.hidden = true;
    alert("Failed to load Pokémon. Check your internet connection and try again.");
    return;
  }
  loadingScreen.hidden = true;

  /* Build cards */
  const cardData = [...pokemons, ...pokemons];
  shuffle(cardData);
  cardData.forEach(poke => createCard(poke));

  /* Bind card events */
  bindCardEvents();

  /* Start timer */
  gameActive  = true;
  lockBoard   = false;
  powerupBtn.disabled = false;
  startTimer();
}

/* ── Fetch Pokémon from PokéAPI ────────────────────────────── */
async function fetchRandomPokemon(count) {
  /* Step 1: get full list (limit to first 1025 — all have official artwork) */
  const listResp = await fetch("https://pokeapi.co/api/v2/pokemon?limit=1025");
  if (!listResp.ok) throw new Error("List fetch failed");
  const listData = await listResp.json();
  const allPokemon = listData.results;

  /* Step 2: pick `count` unique random Pokémon */
  const chosen = pickRandom(allPokemon, count);

  /* Step 3: fetch detail for each to get official artwork */
  const details = await Promise.all(
    chosen.map(p => fetch(p.url).then(r => r.json()))
  );

  return details.map(d => ({
    id:   d.id,
    name: capitalize(d.name),
    img:  d.sprites.other["official-artwork"].front_default
          || d.sprites.front_default
          || "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/0.png",
  }));
}

/* ── Create a card element ─────────────────────────────────── */
function createCard(poke) {
  const card = document.createElement("div");
  card.classList.add("card");
  card.dataset.pokemonId = poke.id;

  const front = document.createElement("img");
  front.classList.add("front_face");
  front.src = poke.img;
  front.alt = poke.name;
  front.draggable = false;

  const back = document.createElement("img");
  back.classList.add("back_face");
  back.src = "back.webp";
  back.alt = "card back";
  back.draggable = false;

  card.appendChild(front);
  card.appendChild(back);
  gameGrid.appendChild(card);
}

/* ── Bind click events to all cards ───────────────────────────*/
function bindCardEvents() {
  document.querySelectorAll(".card").forEach(card => {
    card.addEventListener("click", onCardClick);
  });
}

/* ── Card click handler ────────────────────────────────────── */
function onCardClick() {
  /* Edge cases: board locked, already matched, same card clicked twice */
  if (lockBoard)              return;
  if (!gameActive)            return;
  if (this.classList.contains("matched"))  return;
  if (this === firstCard)     return;

  this.classList.add("flip");
  clicks++;
  updateStatus();

  if (!firstCard) {
    /* First card of the pair */
    firstCard = this;
    return;
  }

  /* Second card of the pair */
  secondCard = this;
  lockBoard  = true;

  checkMatch();
}

/* ── Check if the two flipped cards match ─────────────────── */
function checkMatch() {
  const isMatch = firstCard.dataset.pokemonId === secondCard.dataset.pokemonId;

  if (isMatch) {
    /* Mark both as matched */
    firstCard.classList.add("matched");
    secondCard.classList.add("matched");
    firstCard.removeEventListener("click", onCardClick);
    secondCard.removeEventListener("click", onCardClick);
    matchedPairs++;
    updateStatus();
    resetPair();

    if (matchedPairs === totalPairs) {
      endGame(true);
    }
  } else {
    /* Flip back after delay */
    setTimeout(() => {
      firstCard.classList.remove("flip");
      secondCard.classList.remove("flip");
      resetPair();
    }, 1000);
  }
}

function resetPair() {
  firstCard = null;
  secondCard = null;
  lockBoard  = false;
}

/* ── Timer ─────────────────────────────────────────────────── */
function startTimer() {
  timerDisplay.classList.remove("warning");
  timerDisplay.textContent = formatTime(timeRemaining);

  timerInterval = setInterval(() => {
    timeRemaining--;
    timerDisplay.textContent = formatTime(timeRemaining);

    if (timeRemaining <= 10) {
      timerDisplay.classList.add("warning");
    }

    if (timeRemaining <= 0) {
      clearInterval(timerInterval);
      endGame(false);
    }
  }, 1000);
}

function formatTime(s) {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

/* ── End game ──────────────────────────────────────────────── */
function endGame(won) {
  clearInterval(timerInterval);
  gameActive = false;
  lockBoard  = true;
  powerupBtn.disabled = true;

  /* Prevent any further card flips */
  document.querySelectorAll(".card").forEach(c => {
    c.classList.add("no-click");
    c.removeEventListener("click", onCardClick);
  });

  setTimeout(() => {
    if (won) {
      overlayIcon.textContent  = "🏆";
      overlayTitle.textContent = "You Won!";
      overlayMsg.textContent   = `Matched all ${totalPairs} pairs in ${clicks} clicks!`;
    } else {
      overlayIcon.textContent  = "💀";
      overlayTitle.textContent = "Game Over!";
      overlayMsg.textContent   = `You matched ${matchedPairs} of ${totalPairs} pairs. Try again!`;
    }
    overlay.hidden = false;
  }, 600);
}

/* ── Status bar update ─────────────────────────────────────── */
function updateStatus() {
  clicksDisplay.textContent    = clicks;
  matchedDisplay.textContent   = matchedPairs;
  remainingDisplay.textContent = totalPairs - matchedPairs;
  totalDisplay.textContent     = totalPairs;
  if (!gameActive && timeRemaining === 0 && totalPairs === 0) {
    timerDisplay.textContent = "--";
  }
}

/* ── Power-up: Peek (reveal all cards for 2s) ─────────────── */
function triggerPeek() {
  if (!gameActive || powerupUsed) return;
  powerupUsed = true;
  powerupBtn.disabled   = true;
  powerupBtn.textContent = "⚡ Used!";

  /* Pause the board while peeking */
  const wasLocked = lockBoard;
  lockBoard = true;

  /* Flip all unmatched cards face-up */
  const unmatched = document.querySelectorAll(".card:not(.matched)");
  unmatched.forEach(c => c.classList.add("peek", "flip"));

  /* Flip them back after 2 seconds */
  setTimeout(() => {
    unmatched.forEach(c => {
      c.classList.remove("peek");
      /* Only unflip cards that weren't already flipped as part of current pair */
      if (c !== firstCard && c !== secondCard) {
        c.classList.remove("flip");
      }
    });
    if (!wasLocked) lockBoard = false;
  }, 2000);
}

/* ── Utilities ─────────────────────────────────────────────── */
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function pickRandom(arr, n) {
  const copy = [...arr];
  shuffle(copy);
  return copy.slice(0, n);
}

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/* ── Init on load ──────────────────────────────────────────── */
document.addEventListener("DOMContentLoaded", () => {
  updateStatus();
  resetBtn.disabled   = true;
  powerupBtn.disabled = true;
});
