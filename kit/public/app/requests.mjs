// ④ What a step adds to its request, for the step modules (⑤⑥) to fill:
//
//   requestInput[kind] = c => ({...})       the request's `input` from the screen (plan.md section 4);
//                                         the server's kind registry reads saved values first
//   requestAttach[kind] = async c => Blob  a picture sent with the request after it is copied
//                                         (the free request's "今の画面の画像"); null for none
//
// The request button itself is screens.reqBtn(kind, {off, tip}); the dialog, the copy, the lock,
// the steps, failure and stopping are handled by main.mjs for every kind.
export const requestInput={};
export const requestAttach={};
