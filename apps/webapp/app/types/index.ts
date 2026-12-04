// The barrel components import from (`import type { IconName } from '~/types'`). Keeping the
// entry point stable means a type can move between files here without touching a consumer.
export type { IconName } from './ui';
export type { ChallengedSignIn, LoginOutcome, OwnSession, SignInResult } from './account';
export { API_ERROR_CODES, FEDERATED_REFUSAL_CODES } from './api';
export { GameRefusalReason, GameServerErrorCode, PlaylistImportFailure, RoomEndReason } from './game';
export type { GameRoom, GameSubmission, PlaylistSummary } from './game';
// The room protocol is core's; re-exported so a consumer's `~/types` import stays one line.
export {
  GameClientMessage,
  GameCloseCode,
  GameServerMessage,
  GuessRejectionReason,
} from '@tubeguessr/core/games/enums';
export type {
  GameFinishedPayload,
  GuessLockedPayload,
  GuessRejectedPayload,
  KickPayload,
  Leaderboard,
  PickShare,
  PickSummaryPayload,
  RankedStanding,
  RoundRevealPayload,
  RoundStartPayload,
  RoundTimerPayload,
  Standing,
  ViewerFinishedPayload,
  ViewerRevealPayload,
} from '@tubeguessr/core/games/types';
export type {
  ChannelOption,
  CurrentRound,
  GameRoomListener,
  GameRoomSnapshot,
  GuessPick,
  PickShareRow,
  RevealRow,
  RoomPlayer,
  RoomReconnection,
  RoomPlayerRow,
  RoomSettings,
} from './room';
export { YouTubePlayerHost } from './youtube';
export type { YouTubeIframeApi, YouTubePlayer, YouTubePlayerOptions } from './youtube';
export type {
  ApiClient,
  ApiErrorBody,
  ApiErrorCode,
  ApiErrorDetail,
  ApiErrorViolation,
  ApiRequest,
  AuthResponseBody,
  FederatedRefusalCode,
  HttpMethod,
  IssuedCredential,
  LoginResponseBody,
  MfaChallengeMethodBody,
  MfaChallengeResponseBody,
  MfaMethodsBody,
  MfaProofBody,
  MfaVerifyProof,
  PrincipalResponseBody,
  RecoveryCodesBody,
  SessionResponseBody,
  TotpConfirmationBody,
  TotpEnrollmentBody,
  WebAuthnEnrollmentBody,
  WebAuthnOptionsResponseBody,
} from './api';
