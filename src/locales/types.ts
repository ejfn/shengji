// Translation key shapes retained for helper typing.

export interface CommonTranslations {
  appTitle: string;
  buttons: {
    playCards: string;
    playCards_plural: string;
    selectMore: string;
    selectMore_plural: string;
  };
  loading: string;
  round: string;
  trump: string;
  teams: {
    A: string;
    B: string;
  };
  players: {
    human: string;
    bot1: string;
    bot2: string;
    bot3: string;
  };
  suits: {
    hearts: string;
    diamonds: string;
    clubs: string;
    spades: string;
  };
  language: {
    shortCode: string;
  };
  botNames: string[];
}

export type CommonTranslationKey = string;
export type GameTranslationKey = string;
export type TrumpDeclarationTranslationKey = string;
export type ModalsTranslationKey = string;
