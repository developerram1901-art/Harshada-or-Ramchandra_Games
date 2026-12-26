
const socket = io({
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    timeout: 20000
});

let room = null;
let me = null;
let selected = "tictactoe";
let isHost = false;
let lastState = null;

const $ = id => document.getElementById(id);

const gameList = [
    ["tictactoe", "⭕", "Tic Tac Toe"],
    ["rps", "✊", "Rock Paper Scissors"],
    ["number", "🔢", "Number Hunt"],
    ["math", "🧮", "Math Sprint"],
    ["scramble", "🔤", "Word Scramble"],
    ["reaction", "⚡", "Reaction Race"],
    ["dice", "🎲", "Dice Duel"],
    ["higher", "📈", "Higher / Lower"],
    ["emoji", "🚀", "Emoji Decode"],
    ["quiz", "🧠", "Quiz Battle"],
    ["connect4", "🔴", "Connect Four"],
    ["typing", "⌨️", "Typing Race"]
];

function show(id) {
    ["home", "lobby", "play"].forEach(x => {
        $(x).classList.toggle("hidden", x !== id);
    });
}

function toast(message) {
    $("toast").textContent = message;
    $("toast").style.display = "block";

    setTimeout(() => {
        $("toast").style.display = "none";
    }, 2500);
}

function name() {
    return $("name").value.trim() || "Player";
}

// CONNECTION STATUS
socket.on("connect", () => {
    console.log("Connected to server:", socket.id);
});

socket.on("disconnect", () => {
    isHost = false;
    updateHostButton();
    toast("Server disconnected. Reconnecting...");
});

socket.on("connect_error", error => {
    console.error("Connection error:", error.message);
    toast("Server connection error!");
});

// CREATE ROOM
$("create").onclick = () => {
    if (!socket.connected) {
        toast("Server se connection nahi hai.");
        return;
    }

    socket.emit("create_room", {
        name: name()
    });
};

// JOIN ROOM
$("join").onclick = () => {
    if (!socket.connected) {
        toast("Server se connection nahi hai.");
        return;
    }

    socket.emit("join_room", {
        name: name(),
        code: $("roomInput").value.trim().toUpperCase()
    });
};

// ROOM CREATED
socket.on("room_created", data => {
    room = data.code;
    me = data.player_id;

    console.log("Room created:", room);
    console.log("My player ID:", me);

    show("lobby");
});

// ROOM JOINED
socket.on("joined_room", data => {
    room = data.code;
    me = data.player_id;

    console.log("Joined room:", room);
    console.log("My player ID:", me);

    show("lobby");
});

// ERROR
socket.on("error_message", message => {
    $("homeError").textContent = message;
    $("lobbyError").textContent = message;

    toast(message);
});

// COPY ROOM CODE
$("copy").onclick = () => {
    if (!room) return;

    navigator.clipboard.writeText(room)
        .then(() => toast("Room code copied: " + room))
        .catch(() => toast("Copy failed. Code: " + room));
};

// GAME LIST
$("games").innerHTML = gameList.map(([id, icon, title]) => `
    <div class="gamecard ${id === selected ? "selected" : ""}"
         data-game="${id}">
        <div class="gameicon">${icon}</div>
        <div class="gamename">${title}</div>
    </div>
`).join("");

// SELECT GAME
$("games").onclick = event => {
    const card = event.target.closest("[data-game]");

    if (!card) return;

    selected = card.dataset.game;

    document.querySelectorAll(".gamecard").forEach(card => {
        card.classList.toggle(
            "selected",
            card.dataset.game === selected
        );
    });
};

// HOST BUTTON CONTROL
function updateHostButton() {
    const startButton = $("start");

    if (!startButton) return;

    if (isHost) {
        startButton.disabled = false;
        startButton.textContent = "🚀 Start Game";
        startButton.style.opacity = "1";
        startButton.title = "You are the room host";
    } else {
        startButton.disabled = true;
        startButton.textContent = "Only Host Can Start";
        startButton.style.opacity = "0.5";
        startButton.title = "Wait for the host to start the game";
    }
}

// START GAME
$("start").onclick = () => {
    if (!socket.connected) {
        toast("Server disconnected!");
        return;
    }

    if (!room) {
        toast("Room not found!");
        return;
    }

    if (!isHost) {
        toast("Sirf host game start kar sakta hai.");
        return;
    }

    socket.emit("start_game", {
        code: room,
        game: selected
    });
};

// ROOM UPDATE
socket.on("room_update", data => {
    room = data.code;

    // IMPORTANT:
    // Server host ID ko current Socket.IO ID se compare karo.
    isHost = data.host === socket.id;

    console.log("My Socket ID:", socket.id);
    console.log("Server Host ID:", data.host);
    console.log("Am I Host?", isHost);

    $("roomCode").textContent = data.code;
    $("playCode").textContent = data.code;

    // PLAYER LIST
    $("players").innerHTML = data.players.map(player => `
        <span class="player">
            ${player.name}
            ${player.id === data.host ? " 👑 HOST" : ""}
        </span>
    `).join("");

    updateHostButton();

    // GAME STATUS
    if (data.status === "playing") {
        show("play");
        lastState = data;
        render(data);
    } else {
        show("lobby");
    }
});

// BACK TO LOBBY
$("backLobby").onclick = () => {
    show("lobby");
};

// RESTART GAME
$("restart").onclick = () => {
    if (!isHost) {
        toast("Only host can restart!");
        return;
    }

    socket.emit("restart_game", {
        code: room
    });
};

// GAME ACTION
function act(action) {
    if (!socket.connected || !room) return;

    socket.emit("game_action", {
        code: room,
        action: action
    });
}

// BUTTON GENERATOR
function button(label, fn, cls = "primary") {
    return `<button class="${cls}">${label}</button>`;
}

// RENDER GAME
function render(data) {
    const s = data.state;
    const g = data.game;

    const names = Object.fromEntries(
        data.players.map(player => [player.id, player.name])
    );

    $("gameTitle").textContent =
        gameList.find(game => game[0] === g)?.[2] || g;

    $("scoreboard").innerHTML = data.players.map(player => `
        <span class="score">
            ${player.name} · ⭐ ${player.score}
        </span>
    `).join("");

    const winner = s.winner;

    const winText = winner === "draw"
        ? "It's a draw!"
        : winner
            ? `${names[winner] || "Player"} wins!`
            : "";

    let output = "";

    // TIC TAC TOE
    if (g === "tictactoe") {
        output = `
            <p>${winText || (s.turn === socket.id ? "Your turn" : "Waiting for opponent…")}</p>
            <div class="board">
                ${s.board.map((value, index) => `
                    <button class="cell" data-cell="${index}">
                        ${value}
                    </button>
                `).join("")}
            </div>
        `;
    }

    // ROCK PAPER SCISSORS
    if (g === "rps") {
        output = `
            <h2>Choose your move</h2>
            <div class="choices">
                ${["rock", "paper", "scissors"].map((value, index) => `
                    <button class="choice" data-choice="${value}">
                        ${["✊", "✋", "✌️"][index]}
                    </button>
                `).join("")}
            </div>
            <p>
                ${s.result
                    ? JSON.stringify(s.result.moves) + " · " + winText
                    : Object.keys(s.moves).length + " / " + data.players.length + " moves submitted"}
            </p>
        `;
    }

    // NUMBER HUNT
    if (g === "number") {
        output = `
            <h2>Guess the secret number (1–30)</h2>
            <input id="guess" type="number" min="1" max="30"
                   placeholder="Your guess">
            <button id="guessBtn" class="primary">Guess</button>
            <p>
                ${winText || Object.entries(s.guesses).map(([id, value]) =>
                    (names[id] || "Player") + ": " + value.value +
                    " (" + value.hint + ")"
                ).join(" · ")}
            </p>
        `;
    }

    // MATH SPRINT
    if (g === "math") {
        output = `
            <h2>${s.question}</h2>
            <input id="answer" type="number" placeholder="Answer">
            <button id="answerBtn" class="primary">Submit answer</button>
            <p>${winText || "Be the first to solve it!"}</p>
        `;
    }

    // WORD SCRAMBLE
    if (g === "scramble") {
        output = `
            <p>Unscramble this word</p>
            <div class="big">${s.scrambled}</div>
            <input id="answer" placeholder="Your answer">
            <button id="answerBtn" class="primary">Submit</button>
            <p>${winText}</p>
        `;
    }

    // REACTION RACE
    if (g === "reaction") {
        output = `
            <h2>Reaction Race</h2>
            <p>
                ${s.started
                    ? "Wait for green, then tap!"
                    : "Press ready to start the random countdown."}
            </p>
            <button id="ready" class="primary">
                ${s.started ? "READY…" : "I'm ready"}
            </button>
            <button id="tap" class="primary">TAP NOW!</button>
            <p>
                ${Object.entries(s.times || {}).map(([id, time]) =>
                    (names[id] || "Player") + ": " + time + " ms"
                ).join(" · ")}
                ${winText}
            </p>
        `;
    }

    // DICE DUEL
    if (g === "dice") {
        output = `
            <h2>Roll the dice</h2>
            <button id="roll" class="primary">🎲 Roll</button>
            <p>
                ${Object.entries(s.rolls).map(([id, value]) =>
                    (names[id] || "Player") + ": " + value
                ).join(" · ")}
            </p>
            <p>${winText}</p>
        `;
    }

    // HIGHER OR LOWER
    if (g === "higher") {
        output = `
            <h2>Guess the number (1–100)</h2>
            <input id="guess" type="number" placeholder="Your guess">
            <button id="guessBtn" class="primary">Guess</button>
            <p>
                ${Object.entries(s.guesses).map(([id, value]) =>
                    (names[id] || "Player") + ": " + value.hint
                ).join(" · ")}
                ${winText}
            </p>
        `;
    }

    // EMOJI DECODE
    if (g === "emoji") {
        output = `
            <div class="big">${s.emoji}</div>
            <p>Guess the phrase from emojis</p>
            <input id="answer" placeholder="Your answer">
            <button id="answerBtn" class="primary">Submit</button>
            <p>${winText}</p>
        `;
    }

    // QUIZ BATTLE
    if (g === "quiz") {
        const question = s.question;

        output = `
            <h2>${question.q}</h2>
            <div>
                ${question.a.map((answer, index) => `
                    <button class="secondary quizopt"
                            data-quiz="${index}">
                        ${answer}
                    </button>
                `).join("")}
            </div>
            <p>Question ${s.index + 1} / 5 · ${winText}</p>
        `;
    }

    // CONNECT FOUR
    if (g === "connect4") {
        output = `
            <p>
                ${winText ||
                (s.turn === socket.id ? "Your turn" : "Opponent's turn")}
            </p>
            <div class="connect">
                ${s.board.flatMap(row =>
                    row.map((value, column) => `
                        <button class="dot ${value}"
                                data-col="${column}"
                                title="Column ${column + 1}">
                        </button>
                    `)
                ).join("")}
            </div>
        `;
    }

    // TYPING RACE
    if (g === "typing") {
        output = `
            <h2>Type this sentence as fast as you can</h2>
            <p>${s.phrase}</p>
            <input id="typeText" placeholder="Start typing here">
            <button id="finishType" class="primary">
                Submit finished text
            </button>
            <p>
                ${Object.keys(s.finished).length} /
                ${data.players.length} finished · ${winText}
            </p>
        `;
    }

    // WINNER DISPLAY
    if (winner && winner !== "draw") {
        output += `<div class="big">🏆 ${winText}</div>`;
    } else if (winner === "draw") {
        output += `<div class="big">🤝 Draw!</div>`;
    }

    $("gameArea").innerHTML = output;

    // TIC TAC TOE ACTIONS
    $("gameArea").querySelectorAll("[data-cell]").forEach(button => {
        button.onclick = () => {
            act({
                type: "move",
                index: Number(button.dataset.cell)
            });
        };
    });

    // RPS ACTIONS
    $("gameArea").querySelectorAll("[data-choice]").forEach(button => {
        button.onclick = () => {
            act({
                type: "move",
                choice: button.dataset.choice
            });
        };
    });

    // CONNECT FOUR ACTIONS
    $("gameArea").querySelectorAll("[data-col]").forEach(button => {
        button.onclick = () => {
            act({
                type: "drop",
                col: Number(button.dataset.col)
            });
        };
    });

    // QUIZ ACTIONS
    $("gameArea").querySelectorAll("[data-quiz]").forEach(button => {
        button.onclick = () => {
            act({
                type: "answer",
                value: Number(button.dataset.quiz)
            });
        };
    });

    // NUMBER GUESS
    if ($("guessBtn")) {
        $("guessBtn").onclick = () => {
            act({
                type: "guess",
                value: $("guess").value
            });
        };
    }

    // TEXT ANSWER
    if ($("answerBtn")) {
        $("answerBtn").onclick = () => {
            act({
                type: "answer",
                value: $("answer").value
            });
        };
    }

    // REACTION READY
    if ($("ready")) {
        $("ready").onclick = () => {
            act({ type: "ready" });
        };
    }

    // REACTION TAP
    if ($("tap")) {
        $("tap").onclick = () => {
            act({ type: "tap" });
        };
    }

    // DICE ROLL
    if ($("roll")) {
        $("roll").onclick = () => {
            act({ type: "roll" });
        };
    }

    // TYPING FINISH
    if ($("finishType")) {
        $("finishType").onclick = () => {
            act({
                type: "finish",
                text: $("typeText").value
            });
        };
    }
}

// CHAT
$("sendChat").onclick = sendChat;

$("chatInput").addEventListener("keydown", event => {
    if (event.key === "Enter") {
        sendChat();
    }
});

function sendChat() {
    const message = $("chatInput").value.trim();

    if (!message || !room || !socket.connected) return;

    socket.emit("chat", {
        code: room,
        message: message
    });

    $("chatInput").value = "";
}

// CHAT MESSAGE
socket.on("chat_message", message => {
    const div = document.createElement("div");

    div.textContent = message.name + ": " + message.message;

    $("messages").appendChild(div);
    $("messages").scrollTop = $("messages").scrollHeight;
});
