import { afterEach, describe, expect, it } from "vitest";
import type { AppViewState } from "../../src/app/gameController";
import { changeLanguageCustom } from "../../src/locales";
import {
  Card,
  DeclarationType,
  GamePhase,
  JokerType,
  PlayerId,
  Rank,
  RoundResult,
  Suit,
  TeamId,
} from "../../src/types";
import { renderCard } from "../../src/ui/cards";
import { escapeHtml } from "../../src/ui/escape";
import { renderLLMSettings } from "../../src/ui/menu";
import { renderStartScreen } from "../../src/ui/startScreen";
import {
  findDeclarationOption,
  renderGameScreen,
  renderRoundModal,
} from "../../src/ui/table";
import { initializeGame } from "../../src/utils/gameInitialization";

function createBaseView(overrides: Partial<AppViewState> = {}): AppViewState {
  return {
    screen: "game",
    gameState: initializeGame(),
    selectedCards: [],
    isProcessingPlay: false,
    waitingForAI: false,
    waitingPlayerId: null,
    showTrickResult: false,
    lastTrickWinnerId: null,
    lastTrickPoints: 0,
    lastCompletedTrick: null,
    showRoundComplete: false,
    roundResult: null,
    shouldShowOpportunities: false,
    dealingPaused: false,
    hasSavedGame: false,
    alert: null,
    kittyInteracted: false,
    ...overrides,
  };
}

describe("UI rendering helpers", () => {
  afterEach(() => {
    delete (globalThis as { document?: unknown }).document;
  });

  it("escapes all HTML special characters", () => {
    expect(escapeHtml(`<script attr="x" alt='y'>&`)).toBe(
      "&lt;script attr=&quot;x&quot; alt=&#39;y&#39;&gt;&amp;",
    );
  });

  it("renders interactive hand cards as buttons with aria-pressed and display cards as role=img divs", () => {
    const spadeAce = Card.createCard(Suit.Spades, Rank.Ace, 0);
    const bigJoker = Card.createJoker(JokerType.Big, 0);

    const interactiveHtml = renderCard(spadeAce, {
      interactive: true,
      playable: true,
      selected: true,
    });
    expect(interactiveHtml).toContain("<button");
    expect(interactiveHtml).toContain(`data-card-id="${spadeAce.id}"`);
    expect(interactiveHtml).toContain('aria-pressed="true"');
    expect(interactiveHtml).toContain('aria-label="A of Spades"');
    expect(interactiveHtml).toContain('class="card-corner bottom" aria-hidden="true"');

    const displayHtml = renderCard(bigJoker, { compact: true });
    expect(displayHtml).toContain("<div");
    expect(displayHtml).not.toContain("<button");
    expect(displayHtml).not.toContain("data-card-id");
    expect(displayHtml).toContain('role="img"');
    expect(displayHtml).toContain('aria-label="Big Joker"');
  });

  it("localizes card aria-labels for Simplified Chinese", async () => {
    (globalThis as { document?: { documentElement: { lang: string } } }).document = {
      documentElement: { lang: "en" },
    };
    await changeLanguageCustom("zh");
    const heartTen = Card.createCard(Suit.Hearts, Rank.Ten, 0);
    const smallJoker = Card.createJoker(JokerType.Small, 0);

    expect(renderCard(heartTen)).toContain('aria-label="红桃10"');
    expect(renderCard(smallJoker)).toContain('aria-label="小王"');

    await changeLanguageCustom("en");
  });

  it("renders start screen with aria-pressed language buttons and load button state", () => {
    const disabledHtml = renderStartScreen(false);
    expect(disabledHtml).toContain('data-action="load-game" disabled');
    expect(disabledHtml).toContain('data-lang="en" aria-pressed="true"');
    expect(disabledHtml).toContain('data-lang="zh" aria-pressed="false"');

    const enabledHtml = renderStartScreen(true);
    expect(enabledHtml).not.toContain('data-action="load-game" disabled');
  });

  it("renders accessible dealing panel and self-describing declaration attributes", () => {
    const state = initializeGame();
    state.gamePhase = GamePhase.Dealing;
    const trumpCard = Card.createCard(Suit.Hearts, state.trumpInfo.trumpRank, 0);
    const human = state.players.find((p) => p.isHuman)!;
    human.hand = [trumpCard];
    state.dealingState = {
      isActive: true,
      currentDealingPlayerIndex: 0,
      startingDealingPlayerIndex: 0,
      cardsDealt: 1,
      totalCardsToDeal: 100,
      nextCardIndex: 1,
      paused: false,
    };

    const collapsedHtml = renderGameScreen(createBaseView({ gameState: state }));
    expect(collapsedHtml).toContain('role="button" tabindex="0" data-action="pause-dealing"');

    const expandedHtml = renderGameScreen(
      createBaseView({ gameState: state, dealingPaused: true }),
    );
    expect(expandedHtml).toContain(
      `data-declaration-type="${DeclarationType.Single}" data-declaration-suit="${Suit.Hearts}"`,
    );
    expect(expandedHtml).not.toContain("data-index=");

    const found = findDeclarationOption(state, DeclarationType.Single, Suit.Hearts);
    expect(found?.type).toBe(DeclarationType.Single);
    expect(found?.suit).toBe(Suit.Hearts);
  });

  it("renders round modal with dialog semantics and loss-specific newGame label", () => {
    const state = initializeGame();
    const human = state.players.find((p) => p.isHuman)!;
    const otherTeam = human.team === TeamId.A ? TeamId.B : TeamId.A;
    const result: RoundResult = {
      winningTeam: otherTeam,
      attackingTeamWon: false,
      finalPoints: 0,
      rankAdvancement: 3,
      rankChanges: {
        [TeamId.A]: Rank.Two,
        [TeamId.B]: Rank.Ace,
      },
      gameOver: true,
      gameWinner: otherTeam,
    };

    const html = renderRoundModal(
      createBaseView({
        gameState: state,
        showRoundComplete: true,
        roundResult: result,
      }),
    );
    expect(html).toContain('role="dialog" aria-modal="true"');
    expect(html).toContain('data-action="new-game"');
    expect(html).toContain("Lost!");
  });

  it("preserves custom model draft, escapes attributes/status, and disables save while saving", () => {
    const html = renderLLMSettings(
      true,
      {
        enabled: true,
        apiKey: `key"><script>`,
        useCustomModel: false,
        customModel: "openai/gpt-test",
      },
      {
        saving: true,
        statusText: `Error: <b>bad</b> & "quote"`,
      },
    );
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('id="llm-api-key" type="password" lang="en" placeholder="sk-or-v1-…"');
    expect(html).toContain('autocapitalize="off" autocorrect="off" spellcheck="false"');
    expect(html).toContain('aria-controls="llm-model-suggestions"');
    expect(html).toContain('id="llm-model-suggestions" class="model-suggestions" role="listbox" hidden');
    expect(html).toContain('value="openai/gpt-test"');
    expect(html).toContain('value="key&quot;&gt;&lt;script&gt;"');
    expect(html).toContain("Error: &lt;b&gt;bad&lt;/b&gt; &amp; &quot;quote&quot;");
    expect(html).toContain('data-action="save-llm" disabled');
  });

  it("renders escaped model suggestion buttons with pick-model action", async () => {
    const { renderModelSuggestions } = await import("../../src/ui/menu");
    const html = renderModelSuggestions([
      { id: `vendor/model-"x"`, name: `Model <b>One</b> & Two` },
    ]);
    expect(html).toContain('data-action="pick-model"');
    expect(html).toContain('data-model-id="vendor/model-&quot;x&quot;"');
    expect(html).toContain("Model &lt;b&gt;One&lt;/b&gt; &amp; Two");
  });

  it("applies red/black suit tone classes on trump-chip for suits and big/small jokers", () => {
    const cases: Array<{
      suit: Suit | undefined;
      declarationType?: DeclarationType;
      expected: string;
    }> = [
      { suit: Suit.Hearts, expected: '<strong class="suit-red">' },
      { suit: Suit.Diamonds, expected: '<strong class="suit-red">' },
      { suit: Suit.Spades, expected: '<strong class="suit-black">' },
      { suit: Suit.Clubs, expected: '<strong class="suit-black">' },
      {
        suit: Suit.None,
        declarationType: DeclarationType.BigJokerPair,
        expected: '<strong class="suit-red">',
      },
      {
        suit: Suit.None,
        declarationType: DeclarationType.SmallJokerPair,
        expected: '<strong class="suit-black">',
      },
      { suit: undefined, expected: "<strong>" },
    ];

    for (const { suit, declarationType, expected } of cases) {
      const state = initializeGame();
      state.trumpInfo = { trumpRank: Rank.Three, trumpSuit: suit };
      if (declarationType && state.trumpDeclarationState) {
        state.trumpDeclarationState.currentDeclaration = {
          playerId: PlayerId.Bot1,
          type: declarationType,
          suit: Suit.None,
          cards: [],
          strength: 4,
          timestamp: Date.now(),
        };
      }
      const html = renderGameScreen(createBaseView({ gameState: state }));
      expect(html).toContain(expected);
    }
  });

  it("highlights the active bot pill without rendering a thinking dots indicator", () => {
    const state = initializeGame();
    const bot1Index = state.players.findIndex((p) => p.id === PlayerId.Bot1);
    state.currentPlayerIndex = bot1Index;

    const html = renderGameScreen(
      createBaseView({
        gameState: state,
        waitingForAI: true,
        waitingPlayerId: PlayerId.Bot1,
      }),
    );
    expect(html).toContain("player-label");
    expect(html).toContain("active");
    expect(html).not.toContain('class="thinking');
  });
});
