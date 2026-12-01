// Anything typed or answered while signed in must not stay behind for the next person on the same computer.
// Chats are kept only for the open tab (sessionStorage), separately for each person, and removed on sign-out.
const PREFIX = 'sves_chat'

export const chatKey = (user) => `${PREFIX}:${user ? user.id : 'visitor'}`

/** Removes every saved chat, including the old shared one that earlier versions kept in localStorage. */
export function clearChats() {
  for (const kind of ['localStorage', 'sessionStorage']) {
    try {
      const store = window[kind]
      Object.keys(store).filter((k) => k.startsWith(PREFIX)).forEach((k) => store.removeItem(k))
    } catch { /* storage unavailable */ }
  }
}

/** The old shared chat is removed as soon as the new version opens. */
export function clearOldChat() {
  try { window.localStorage.removeItem('sves_chat_messages') } catch { /* storage unavailable */ }
}
