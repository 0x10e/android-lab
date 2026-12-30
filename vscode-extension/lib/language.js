/* The language of the extension's own messages. L('Türkçe', 'English') picks one, like in the studio pages. */
let english = false;
module.exports = {
    L: (tr, en) => (english ? en : tr),
    setLanguage: (lang) => { english = lang !== 'tr'; }
};
