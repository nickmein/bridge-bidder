(function () {
    "use strict";

    /* ---- State ---- */
    let quizData = null;
    let questions = [];
    let currentIndex = 0;
    let correctFirstTry = 0;
    let answeredCount = 0;
    let wrongQuestions = [];
    let questionAnsweredCorrectly = false;
    let hintShown = false;
    let isRetryMode = false;

    /* ---- DOM refs ---- */
    const $ = (id) => document.getElementById(id);
    const screenSelect  = $("screen-select");
    const screenQuiz    = $("screen-quiz");
    const screenResults = $("screen-results");
    const moduleList    = $("module-list");
    const btnSelectAll  = $("btn-select-all");
    const btnDeselectAll= $("btn-deselect-all");
    const btnStart      = $("btn-start");
    const shuffleOption = $("shuffle-option");
    const progressBar   = $("progress-bar");
    const progressLabel = $("progress-label");
    const scoreLabel    = $("score-label");
    const scenarioText  = $("scenario-text");
    const biddingBody   = $("bidding-body");
    const handSpades    = $("hand-spades");
    const handHearts    = $("hand-hearts");
    const handDiamonds  = $("hand-diamonds");
    const handClubs     = $("hand-clubs");
    const bidButtons    = $("bid-buttons");
    const feedbackArea  = $("feedback-area");
    const feedbackIcon  = $("feedback-icon");
    const feedbackText  = $("feedback-text");
    const hintArea      = $("hint-area");
    const hintText      = $("hint-text");
    const btnHint       = $("btn-hint");
    const btnNext       = $("btn-next");
    const scoreCircle   = $("score-circle");
    const scorePct      = $("score-percentage");
    const resultsSummary= $("results-summary");
    const btnRetryWrong = $("btn-retry-wrong");
    const btnRestart    = $("btn-restart");
    const btnBack       = $("btn-back");

    /* ---- Helper: Calculate Bid Value for Insufficient Bids ---- */
    // Assigns a mathematical value to a bid (e.g., 1C = 11, 1NT = 15, 7NT = 75)
    function getBidValue(bid) {
        if (!bid) return 0;
        const match = bid.match(/^([1-7])(C|D|H|S|NT)$/i);
        if (!match) return 0;
        
        const level = parseInt(match[1], 10);
        const suit = match[2].toUpperCase();
        const suitRanks = { "C": 1, "D": 2, "H": 3, "S": 4, "NT": 5 };
        
        return (level * 10) + suitRanks[suit];
    }

    function bidToHTML(bid) {
        if (!bid || bid === "-") return "";
        if (bid === "?") return '<span class="bid-question">?</span>';
        if (bid === "Pass" || bid === "pass" || bid === "PASS") return "Pass";
        if (bid === "X" || bid === "Dbl") return "X";
        
        // Return plain text (e.g. 1NT, 2H) to match physical bidding slips
        const m = bid.match(/^(\d)(NT|C|D|H|S)$/i);
        if (m) {
            return m[1] + m[2].toUpperCase();
        }
        return bid;
    }

    /* ---- Load data ---- */
    async function loadData() {
        const resp = await fetch("beginners_quiz.json");
        quizData = await resp.json();
        buildModuleList();
    }

    function buildModuleList() {
        moduleList.innerHTML = "";
        quizData.modules.forEach((mod) => {
            const div = document.createElement("div");
            div.className = "module-item";
            div.dataset.module = mod.module;
            div.innerHTML =
                '<input type="checkbox" data-mod="' + mod.module + '">' +
                '<span class="module-number">' + mod.module + '</span>' +
                '<span class="module-title">' + mod.title + '</span>' +
                '<span class="module-count">(' + mod.questions.length + ' Qs)</span>';
            div.addEventListener("click", function (e) {
                if (e.target.tagName === "INPUT") return;
                const cb = div.querySelector("input");
                cb.checked = !cb.checked;
                div.classList.toggle("selected", cb.checked);
                updateStartBtn();
            });
            div.querySelector("input").addEventListener("change", function () {
                div.classList.toggle("selected", this.checked);
                updateStartBtn();
            });
            moduleList.appendChild(div);
        });
    }

    function getSelectedModules() {
        return Array.from(moduleList.querySelectorAll("input:checked")).map(
            (cb) => parseInt(cb.dataset.mod)
        );
    }

    function updateStartBtn() {
        btnStart.disabled = getSelectedModules().length === 0;
    }

    /* ---- Shuffle ---- */
    function shuffle(arr) {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    }

    /* ---- Build bid button grid (Levels 1-7) ---- */
    function buildBidGrid() {
        bidButtons.innerHTML = "";
        
        const suits = ["C", "D", "H", "S", "NT"];

        // Generate levels 1 through 7
        for (let level = 1; level <= 7; level++) {
            const rowDiv = document.createElement("div");
            rowDiv.className = "bid-row";
            
            suits.forEach(suit => {
                const bidStr = level + suit;
                const btn = document.createElement("button");
                btn.className = "bid-btn";
                btn.dataset.bid = bidStr;
                btn.innerHTML = bidStr; // Plain text
                btn.addEventListener("click", () => handleBid(bidStr));
                rowDiv.appendChild(btn);
            });
            bidButtons.appendChild(rowDiv);
        }

        // Add Pass and X actions
        const actionRow = document.createElement("div");
        actionRow.className = "bid-row action-row-bids";
        
        ["Pass", "X"].forEach(bid => {
            const btn = document.createElement("button");
            btn.className = "bid-btn";
            btn.dataset.bid = bid;
            btn.innerHTML = bid;
            btn.addEventListener("click", () => handleBid(bid));
            actionRow.appendChild(btn);
        });
        
        bidButtons.appendChild(actionRow);
    }

    /* ---- Start quiz ---- */
    function startQuiz(questionList) {
        questions = questionList;
        currentIndex = 0;
        correctFirstTry = 0;
        answeredCount = 0;
        wrongQuestions = [];
        showScreen(screenQuiz);
        buildBidGrid();
        showQuestion();
    }

    /* ---- Show a question ---- */
    function showQuestion() {
        const q = questions[currentIndex];
        questionAnsweredCorrectly = false;
        hintShown = false;

        // Progress
        progressLabel.textContent = "Question " + (currentIndex + 1) + " of " + questions.length;
        scoreLabel.textContent = "Score: " + correctFirstTry + "/" + answeredCount;
        progressBar.style.width = ((currentIndex / questions.length) * 100) + "%";

        // Scenario
        scenarioText.textContent = q.scenario;

        // Hand
        handSpades.textContent   = q.cards.spades === "-" ? "\u2014" : q.cards.spades;
        handHearts.textContent   = q.cards.hearts === "-" ? "\u2014" : q.cards.hearts;
        handDiamonds.textContent = q.cards.diamonds === "-" ? "\u2014" : q.cards.diamonds;
        handClubs.textContent    = q.cards.clubs === "-" ? "\u2014" : q.cards.clubs;

        // Bidding
        buildBiddingTable(q);

        // Reset UI & Set button states based on current auction
        feedbackArea.classList.add("hidden");
        feedbackArea.classList.remove("correct", "incorrect");
        hintArea.classList.add("hidden");
        btnHint.classList.remove("hidden");
        btnNext.classList.add("hidden");
        
        setInitialBidButtonStates(q.bidding);
    }

    function buildBiddingTable(q) {
        biddingBody.innerHTML = "";
        const dealer = (q.dealer || "South").charAt(0).toUpperCase();
        const seatOrder = ["N", "E", "S", "W"];
        const dealerIdx = seatOrder.indexOf(dealer);

        const bids = q.bidding || [];
        const cells = [];
        
        // Pad before dealer
        for (let i = 0; i < dealerIdx; i++) cells.push("");
        bids.forEach((b) => cells.push(b));

        let row = null;
        for (let i = 0; i < cells.length; i++) {
            if (i % 4 === 0) {
                row = document.createElement("tr");
                biddingBody.appendChild(row);
            }
            const td = document.createElement("td");
            td.innerHTML = bidToHTML(cells[i]);
            row.appendChild(td);
        }
        
        if (row) {
            while (row.children.length < 4) {
                row.appendChild(document.createElement("td"));
            }
        }
    }

    /* ---- Disable insufficient bids ---- */
    function setInitialBidButtonStates(biddingArray) {
        let highestBidValue = 0;
        
        // Find the highest bid in the auction so far
        if (biddingArray) {
            biddingArray.forEach(bid => {
                const val = getBidValue(bid);
                if (val > highestBidValue) {
                    highestBidValue = val;
                }
            });
        }

        // Disable any button that is equal to or lower than the highest bid
        bidButtons.querySelectorAll(".bid-btn").forEach((btn) => {
            const bid = btn.dataset.bid;
            if (bid === "Pass" || bid === "X") {
                btn.disabled = false; // Action bids are generally always available
            } else {
                const btnVal = getBidValue(bid);
                btn.disabled = (btnVal > 0 && btnVal <= highestBidValue);
            }
        });
    }

    function enableAllBidButtons(enabled) {
        bidButtons.querySelectorAll(".bid-btn").forEach((btn) => {
            btn.disabled = !enabled;
        });
    }

    /* ---- Handle answer ---- */
    function handleBid(bid) {
        if (questionAnsweredCorrectly) return;
        const q = questions[currentIndex];
        const correct = bid.toUpperCase() === q.correctAnswer.toUpperCase();

        if (correct) {
            questionAnsweredCorrectly = true;
            if (!hintShown) {
                correctFirstTry++;
            }
            answeredCount++;
            showFeedback(true, q.successMessage);
            enableAllBidButtons(false); // Lock in the answer
            btnHint.classList.add("hidden");
            btnNext.classList.remove("hidden");
            btnNext.textContent = currentIndex < questions.length - 1 ? "Next Question" : "See Results";
        } else {
            if (!hintShown) {
                if (!wrongQuestions.find((wq) => wq.questionId === q.questionId)) {
                    wrongQuestions.push(q);
                }
            }
            hintShown = true;
            const errMsg = (q.specificErrors && q.specificErrors[bid]) || q.defaultError;
            showFeedback(false, errMsg);
            btnHint.classList.remove("hidden");
        }
        scoreLabel.textContent = "Score: " + correctFirstTry + "/" + answeredCount;
    }

    function hideFeedback() {
        feedbackArea.classList.add("hidden");
        feedbackArea.classList.remove("correct", "incorrect");
    }

    function hideHint() {
        hintArea.classList.add("hidden");
    }

    function showFeedback(isCorrect, message) {
        hideHint();
        feedbackArea.classList.remove("hidden", "correct", "incorrect");
        feedbackArea.classList.add(isCorrect ? "correct" : "incorrect");
        feedbackIcon.textContent = isCorrect ? "\u2714" : "\u2718";
        feedbackText.textContent = message;
    }

    /* ---- Show Results ---- */
    function showResults() {
        showScreen(screenResults);
        const total = questions.length;
        const pct = total > 0 ? Math.round((correctFirstTry / total) * 100) : 0;
        scorePct.textContent = pct + "%";

        if (pct >= 80) {
            scoreCircle.style.borderColor = "var(--green-dark)";
            scoreCircle.style.background = "var(--green-light)";
            scorePct.style.color = "var(--green-dark)";
        } else if (pct >= 50) {
            scoreCircle.style.borderColor = "var(--gold)";
            scoreCircle.style.background = "var(--gold-light)";
            scorePct.style.color = "#6d5a10";
        } else {
            scoreCircle.style.borderColor = "var(--red)";
            scoreCircle.style.background = "var(--red-light)";
            scorePct.style.color = "var(--red)";
        }

        const wrongCount = wrongQuestions.length;
        let msg = "You answered " + correctFirstTry + " out of " + total +
                  " questions correctly on your first attempt (" + pct + "%).";
        if (wrongCount > 0) {
            msg += "\n\nYou got " + wrongCount + " question" + (wrongCount > 1 ? "s" : "") +
                   " wrong on the first attempt.";
        } else {
            msg += "\n\nPerfect score! Well done!";
        }
        resultsSummary.textContent = msg;

        if (wrongCount > 0) {
            btnRetryWrong.classList.remove("hidden");
        } else {
            btnRetryWrong.classList.add("hidden");
        }
    }

    /* ---- Screen switching ---- */
    function showScreen(screen) {
        [screenSelect, screenQuiz, screenResults].forEach((s) =>
            s.classList.remove("active")
        );
        screen.classList.add("active");
        window.scrollTo(0, 0);
    }

    /* ---- Event listeners ---- */
    btnSelectAll.addEventListener("click", () => {
        moduleList.querySelectorAll("input").forEach((cb) => {
            cb.checked = true;
            cb.closest(".module-item").classList.add("selected");
        });
        updateStartBtn();
    });

    btnDeselectAll.addEventListener("click", () => {
        moduleList.querySelectorAll("input").forEach((cb) => {
            cb.checked = false;
            cb.closest(".module-item").classList.remove("selected");
        });
        updateStartBtn();
    });

    btnStart.addEventListener("click", () => {
        const selectedMods = getSelectedModules();
        if (selectedMods.length === 0) return;

        let allQs = [];
        selectedMods.forEach((modNum) => {
            const mod = quizData.modules.find((m) => m.module === modNum);
            if (mod) allQs = allQs.concat(mod.questions);
        });

        if (shuffleOption.checked) shuffle(allQs);

        isRetryMode = false;
        startQuiz(allQs);
    });

    btnHint.addEventListener("click", () => {
        const q = questions[currentIndex];
        hideFeedback();
        hintArea.classList.remove("hidden");
        hintText.textContent = q.hint;
        btnHint.classList.add("hidden");
        hintShown = true;
    });

    btnNext.addEventListener("click", () => {
        currentIndex++;
        if (currentIndex < questions.length) {
            showQuestion();
        } else {
            showResults();
        }
    });

    btnRetryWrong.addEventListener("click", () => {
        isRetryMode = true;
        const retryQs = wrongQuestions.slice();
        shuffle(retryQs);
        wrongQuestions = [];
        correctFirstTry = 0;
        answeredCount = 0;
        startQuiz(retryQs);
    });

    btnRestart.addEventListener("click", () => {
        showScreen(screenSelect);
    });

    btnBack.addEventListener("click", () => {
        if (confirm("Are you sure you want to leave the quiz? Your progress will be lost.")) {
            showScreen(screenSelect);
        }
    });

    /* ---- Init ---- */
    loadData();
})();