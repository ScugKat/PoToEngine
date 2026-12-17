const none = () => Promise.resolve(undefined);
const list = () => Promise.resolve([]);
module.exports = {
	findFriends: list, findFriendIds: list, findHideIds: list, findHideIdsRev: list, findAllCharacters: list,
	findAccountSafe: none, updateAccount: none, queryCharacter: none, addHide: none, updateAccounts: none,
	Account: {}, Character: {}, Event: {}, SupporterInvite: {}, Auth: {}, Origin: {},
};
