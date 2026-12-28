# French check (TASK-0046)

Thank you for helping! SkillQuest is a learning website for children aged 10 to 14. Children
can now use it in French, and practise reading the clock and doing sums in French. Nobody in
our team speaks French as a first language, so we would like a French speaker to read the
French below.

**What to do:** for each line, put an **x** in "OK?" if the French is right and natural for a
child, or write a better wording in the last column. The English column says what the line
means. You can also look at the site itself. Short answers are perfect.

Things that look odd but are on purpose:

- `{{name}}`, `{{count}}` and similar are filled in by the site (a name, a number). Please keep them.
- There is a small non-breaking space before `!`, `?` and `:`, as in French typography.

## 1. Four questions about telling the time

1. For a time like 3:37, do French children say "quatre heures moins vingt-trois" (what we use
   now) or "trois heures trente-sept"?
2. Our clock has no morning or evening. For 12 o'clock, should it say "douze heures" (now),
   "midi", or "minuit"?
3. For 3:01: "trois heures une" (now) or "trois heures une minute"?
4. We write "vingt et une" (old spelling). Do schools teach "vingt-et-une" (1990 spelling) instead?

## 2. Clock times as the game says them

Every 5 minutes for one hour, plus some odd minutes. The game always uses the same rule, so
correcting a few of these corrects all 720 times.

| Clock | English | French | OK? | Better wording |
|---|---|---|---|---|
| 3:00 | three o'clock | trois heures |  |  |
| 3:05 | five past three | trois heures cinq |  |  |
| 3:10 | ten past three | trois heures dix |  |  |
| 3:15 | quarter past three | trois heures et quart |  |  |
| 3:20 | twenty past three | trois heures vingt |  |  |
| 3:25 | twenty-five past three | trois heures vingt-cinq |  |  |
| 3:30 | half past three | trois heures et demie |  |  |
| 3:35 | twenty-five to four | quatre heures moins vingt-cinq |  |  |
| 3:40 | twenty to four | quatre heures moins vingt |  |  |
| 3:45 | quarter to four | quatre heures moins le quart |  |  |
| 3:50 | ten to four | quatre heures moins dix |  |  |
| 3:55 | five to four | quatre heures moins cinq |  |  |
| 3:01 | one minute past three | trois heures une |  |  |
| 3:07 | seven minutes past three | trois heures sept |  |  |
| 3:21 | twenty-one minutes past three | trois heures vingt et une |  |  |
| 3:29 | twenty-nine minutes past three | trois heures vingt-neuf |  |  |
| 3:31 | twenty-nine minutes to four | quatre heures moins vingt-neuf |  |  |
| 3:37 | twenty-three minutes to four | quatre heures moins vingt-trois |  |  |
| 3:39 | twenty-one minutes to four | quatre heures moins vingt et une |  |  |
| 3:59 | one minute to four | quatre heures moins une |  |  |
| 12:00 | twelve o'clock | douze heures |  |  |
| 12:30 | half past twelve | douze heures et demie |  |  |
| 12:45 | quarter to one | une heure moins le quart |  |  |
| 1:00 | one o'clock | une heure |  |  |
| 1:15 | quarter past one | une heure et quart |  |  |
| 11:40 | twenty to twelve | douze heures moins vingt |  |  |
| 12:05 | five past twelve | douze heures cinq |  |  |

## 3. Every French text on the site (300 lines)

The texts after a wrong answer in Tell the time ("why.*") are shown with a time from section 2
in place of `{{time}}`, e.g. "On dit trois heures et quart."

### Admin pages (adults only)

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| Admin | Admin | `link` |  |  |
| Admin | Administration | `title` |  |  |
| Here you can see everyone who uses SkillQuest, add a new user, and change, unlock or delete a user. | Ici, vous voyez toutes les personnes qui utilisent SkillQuest et vous pouvez ajouter un utilisateur. | `intro` |  |  |
| Back to the home page | Retour à l’accueil | `back` |  |  |
| Users | Utilisateurs | `users.title` |  |  |
| Loading users... | Chargement des utilisateurs… | `users.loading` |  |  |
| No users yet. | Pas encore d’utilisateurs. | `users.empty` |  |  |
| Role | Rôle | `users.role` |  |  |
| Language | Langue | `users.language` |  |  |
| Created | Créé le | `users.created` |  |  |
| Locked ({{minutes}} min) | Bloqué ({{minutes}} min) | `users.locked` |  |  |
| What to do with {{name}} | Que faire avec {{name}} | `users.actions` |  |  |
| Edit | Modifier | `users.edit` |  |  |
| Edit {{name}} | Modifier {{name}} | `users.editLabel` |  |  |
| Unlock | Débloquer | `users.unlock` |  |  |
| Unlock {{name}} | Débloquer {{name}} | `users.unlockLabel` |  |  |
| Delete | Supprimer | `users.delete` |  |  |
| Delete {{name}} | Supprimer {{name}} | `users.deleteLabel` |  |  |
| Progress | Progression | `users.progress` |  |  |
| Progress for {{name}} | Progression de {{name}} | `users.progressLabel` |  |  |
| Games {{name}} has played | Jeux auxquels {{name}} a joué | `progress.title` |  |  |
| Loading progress... | Chargement de la progression… | `progress.loading` |  |  |
| Has not played yet. | N’a pas encore joué. | `progress.none` |  |  |
| Level | Niveau | `progress.level` |  |  |
| Last played | Dernière partie | `progress.lastPlayed` |  |  |
| {{date}} ({{relative}}) | {{date}} ({{relative}}) | `progress.when` |  |  |
| today | aujourd’hui | `progress.today` |  |  |
| yesterday | hier | `progress.yesterday` |  |  |
| {{count}} day ago | il y a {{count}} jour | `progress.daysAgo_one` |  |  |
| {{count}} days ago | il y a {{count}} jours | `progress.daysAgo_other` |  |  |
| Kid | Enfant | `roles.learner` |  |  |
| Grown-up | Adulte | `roles.admin` |  |  |
| New user | Nouvel utilisateur | `form.title` |  |  |
| Choose a nickname, not a real name. Give the PIN to the new user. | Choisissez un pseudo, pas un vrai nom. Donnez le code PIN au nouvel utilisateur. | `form.intro` |  |  |
| Username | Nom d’utilisateur | `form.username` |  |  |
| 3 to 20 letters (a-z), numbers, - or _. For example ola_99. | 3 à 20 lettres (a-z), chiffres, - ou _. Par exemple ola_99. | `form.usernameHint` |  |  |
| Use 3 to 20 letters (a-z), numbers, - or _. | Utilisez 3 à 20 lettres (a-z), chiffres, - ou _. | `form.usernameInvalid` |  |  |
| That username is taken. Pick another one. | Ce nom d’utilisateur est déjà pris. Choisissez-en un autre. | `form.usernameTaken` |  |  |
| PIN | Code PIN | `form.pin` |  |  |
| A kid's PIN is 4 to 8 numbers. | Le code PIN d’un enfant a 4 à 8 chiffres. | `form.pinHintLearner` |  |  |
| A grown-up's PIN is 6 to 8 numbers. | Le code PIN d’un adulte a 6 à 8 chiffres. | `form.pinHintAdmin` |  |  |
| The PIN must be 4 to 8 numbers. | Le code PIN doit avoir 4 à 8 chiffres. | `form.pinInvalidLearner` |  |  |
| A grown-up's PIN must be 6 to 8 numbers. | Le code PIN d’un adulte doit avoir 6 à 8 chiffres. | `form.pinInvalidAdmin` |  |  |
| Type the PIN again | Retapez le code PIN | `form.pinConfirm` |  |  |
| So we know it is typed right. | Pour vérifier qu’il est bien tapé. | `form.pinConfirmHint` |  |  |
| The two PINs are not the same. Type them again. | Les deux codes PIN ne sont pas identiques. Retapez-les. | `form.pinMismatch` |  |  |
| Who is it for? | Pour qui ? | `form.role` |  |  |
| Language | Langue | `form.language` |  |  |
| Create | Créer | `form.submit` |  |  |
| User {{name}} created. | Utilisateur {{name}} créé. | `form.created` |  |  |
| Changes for {{name}} saved. | Modifications pour {{name}} enregistrées. | `notice.saved` |  |  |
| {{name}} can sign in again. | {{name}} peut de nouveau se connecter. | `notice.unlocked` |  |  |
| {{name}} was deleted. | {{name}} a été supprimé. | `notice.deleted` |  |  |
| Edit {{name}} | Modifier {{name}} | `edit.title` |  |  |
| Change what you need and press Save. | Changez ce qu’il faut, puis appuyez sur Enregistrer. | `edit.intro` |  |  |
| New PIN | Nouveau code PIN | `edit.pin` |  |  |
| Leave empty to keep the PIN. A new PIN signs {{name}} out on every device. | Laissez vide pour garder le code PIN. Un nouveau code PIN déconnecte {{name}} sur tous ses appareils. | `edit.pinHint` |  |  |
| A grown-up needs a new PIN of 6 to 8 numbers. | Un adulte a besoin d’un nouveau code PIN de 6 à 8 chiffres. | `edit.pinHintPromote` |  |  |
| Type the new PIN again | Retapez le nouveau code PIN | `edit.pinConfirm` |  |  |
| Save | Enregistrer | `edit.save` |  |  |
| Cancel | Annuler | `edit.cancel` |  |  |
| Delete {{name}}? | Supprimer {{name}} ? | `delete.title` |  |  |
| {{name}} and all of their progress will be lost. This can't be undone. | {{name}} et toute sa progression seront perdus. C’est définitif. | `delete.body` |  |  |
| Yes, delete | Oui, supprimer | `delete.confirm` |  |  |
| Cancel | Annuler | `delete.cancel` |  |  |

### Loading a game

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| Loading the game… | Chargement du jeu… | `loading` |  |  |
| We couldn't find that game. | Nous n’avons pas trouvé ce jeu. | `notFound` |  |  |
| The game didn't load. Check your internet connection and try again. | Le jeu ne s’est pas chargé. Vérifie ta connexion Internet et réessaie. | `loadFailed` |  |  |
| Back to the start page | Retour à l’accueil | `back` |  |  |

### Sign-in page

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| Welcome! Sign in to start your learning adventure. | Bienvenue ! Connecte-toi pour commencer ton aventure d’apprentissage. | `login.intro` |  |  |
| Username | Nom d’utilisateur | `login.username` |  |  |
| Your nickname, for example ola_99. | Ton pseudo, par exemple ola_99. | `login.usernameHint` |  |  |
| Use 3 to 20 letters (a-z), numbers, - or _. | Utilise 3 à 20 lettres (a-z), chiffres, - ou _. | `login.usernameInvalid` |  |  |
| PIN | Code PIN | `login.pin` |  |  |
| Your secret code: 4 to 8 numbers. | Ton code secret : 4 à 8 chiffres. | `login.pinHint` |  |  |
| Your PIN is 4 to 8 numbers. | Ton code PIN a 4 à 8 chiffres. | `login.pinInvalid` |  |  |
| Sign in | Se connecter | `login.submit` |  |  |
| Too many tries. Wait {{count}} minute and try again. | Trop d’essais. Attends {{count}} minute et réessaie. | `login.tooManyTries_one` |  |  |
| Too many tries. Wait {{count}} minutes and try again. | Trop d’essais. Attends {{count}} minutes et réessaie. | `login.tooManyTries_other` |  |  |
| Sign out | Se déconnecter | `signOut` |  |  |
| Loading... | Chargement… | `loading` |  |  |

### Everywhere (errors, greeting)

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| SkillQuest | SkillQuest | `app.name` |  |  |
| Hello, {{name}}! | Bonjour, {{name}} ! | `hello.title` |  |  |
| Welcome to SkillQuest. Your learning adventure starts here. | Bienvenue sur SkillQuest. Ton aventure d’apprentissage commence ici. | `hello.body` |  |  |
| Language | Langue | `language.label` |  |  |
| We couldn't find what you were looking for. | Nous n’avons pas trouvé ce que tu cherchais. | `errors.NOT_FOUND` |  |  |
| We couldn't find that game. | Nous n’avons pas trouvé ce jeu. | `errors.APP_NOT_FOUND` |  |  |
| Something you typed doesn't look right. Check it and try again. | Quelque chose que tu as tapé ne semble pas correct. Vérifie et réessaie. | `errors.VALIDATION` |  |  |
| Please sign in first. | Connecte-toi d’abord. | `errors.AUTH_REQUIRED` |  |  |
| Wrong username or PIN. Try again. | Nom d’utilisateur ou code PIN incorrect. Réessaie. | `errors.AUTH_INVALID` |  |  |
| You're not allowed to do that. | Tu n’as pas le droit de faire ça. | `errors.FORBIDDEN` |  |  |
| Too many tries. Wait a little while and try again. | Trop d’essais. Attends un peu et réessaie. | `errors.RATE_LIMITED` |  |  |
| That one is already taken. Try something else. | C’est déjà pris. Essaie autre chose. | `errors.CONFLICT` |  |  |
| That username is already taken. Pick another one. | Ce nom d’utilisateur est déjà pris. Choisis-en un autre. | `errors.USERNAME_TAKEN` |  |  |
| That code doesn't work. Ask for a new one. | Ce code ne marche pas. Demandes-en un nouveau. | `errors.SETUP_INVALID` |  |  |
| This page must be opened with a secure (https) address. Check the address and try again. | Cette page doit être ouverte avec une adresse sécurisée (https). Vérifie l’adresse et réessaie. | `errors.HTTPS_REQUIRED` |  |  |
| You can't delete your own account. | Tu ne peux pas supprimer ton propre compte. | `errors.CANNOT_DELETE_SELF` |  |  |
| There must always be at least one grown-up. Make someone else a grown-up first. | Il doit toujours y avoir au moins un adulte. Fais d’abord de quelqu’un d’autre un adulte. | `errors.LAST_ADMIN` |  |  |
| Something went wrong on our side. Try again later. | Un problème est survenu de notre côté. Réessaie plus tard. | `errors.INTERNAL` |  |  |
| Can't reach SkillQuest. Check your internet connection and try again. | Impossible de joindre SkillQuest. Vérifie ta connexion Internet et réessaie. | `errors.NETWORK` |  |  |
| Something went wrong. Try again. | Un problème est survenu. Réessaie. | `errors.UNKNOWN` |  |  |

### Start page (game cards)

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| Pick a game and let's play! | Choisis un jeu et c’est parti ! | `subtitle` |  |  |
| Your games | Tes jeux | `games.title` |  |  |
| Loading your games… | Chargement de tes jeux… | `games.loading` |  |  |
| Level {{level}} | Niveau {{level}} | `card.level` |  |  |
| {{xp}} XP | {{xp}} XP | `card.xp` |  |  |
| New! | Nouveau ! | `card.new` |  |  |
| Play | Jouer | `card.play` |  |  |
| No games yet | Pas encore de jeux | `empty.title` |  |  |
| Your first game is on its way. Check back soon! | Ton premier jeu arrive bientôt. Reviens vite ! | `empty.body` |  |  |
| Oops! We couldn't load your games. | Oups ! Nous n’avons pas pu charger tes jeux. | `error.body` |  |  |
| We can't reach SkillQuest. Check your internet connection. | Impossible de joindre SkillQuest. Vérifie ta connexion Internet. | `error.network` |  |  |
| Try again | Réessayer | `error.retry` |  |  |

### Otto the otter

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| Otto | Otto | `name` |  |  |
| Otto the otter | Otto la loutre | `label.idle` |  |  |
| Otto cheering | Otto qui applaudit | `label.cheer` |  |  |
| Otto thinking it over with you | Otto qui réfléchit avec toi | `label.help` |  |  |
| Otto waving | Otto qui fait coucou | `label.wave` |  |  |
| Ahoy! Sign in to set sail. | Ohé ! Connecte-toi pour lever l’ancre. | `greeting.login` |  |  |
| Ahoy, {{name}}! | Ohé, {{name}} ! | `greeting.home` |  |  |
| Great job! | Bravo ! | `game.right.1` |  |  |
| Well done! | Bien joué ! | `game.right.2` |  |  |
| You've got it! | Tu as trouvé ! | `game.right.3` |  |  |
| Almost! Let's look together. | Presque ! Regardons ensemble. | `game.wrong.1` |  |  |
| Good try! Let's look at the hands. | Bel essai ! Regardons les aiguilles. | `game.wrong.2` |  |  |
| Nearly there! Let's work it out together. | Tu y es presque ! Cherchons ensemble. | `game.wrong.3` |  |  |
| What a round! I'm proud of you! | Quelle manche ! Je suis fier de toi ! | `game.roundCheer` |  |  |
| Every round makes you better. Let's keep practising! | Chaque manche te fait progresser. On continue à s’entraîner ! | `game.roundHelp` |  |  |

### My rewards page

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| My rewards | Mes récompenses | `link` |  |  |
| My rewards | Mes récompenses | `title` |  |  |
| Play any game to earn reward XP. You can earn up to {{cap}} reward XP a day. | Joue à n’importe quel jeu pour gagner des XP de récompense. Tu peux en gagner jusqu’à {{cap}} par jour. | `intro` |  |  |
| Reward XP: {{xp}} | XP de récompense : {{xp}} | `total` |  |  |
| Today: {{xp}} / {{cap}} reward XP | Aujourd’hui : {{xp}} / {{cap}} XP de récompense | `today` |  |  |
| {{xp}} / {{target}} XP to the next reward | {{xp}} / {{target}} XP jusqu’à la prochaine récompense | `next` |  |  |
| You have unlocked every reward. Amazing! | Tu as débloqué toutes les récompenses. Bravo ! | `complete` |  |  |
| Unlocked | Tu l’as ! | `unlocked` |  |  |
| Unlocks at {{xp}} XP | Se débloque à {{xp}} XP | `unlocksAt` |  |  |
| Loading your rewards… | Chargement de tes récompenses… | `loading` |  |  |
| Oops! We couldn't load your rewards. | Oups ! Nous n’avons pas pu charger tes récompenses. | `error` |  |  |
| Try again | Réessayer | `retry` |  |  |
| Back to the start page | Retour à l’accueil | `back` |  |  |
| New reward: {{name}}! | Nouvelle récompense : {{name}} ! | `notice.newReward` |  |  |
| Today's reward XP is full. Come back tomorrow! | Les XP de récompense du jour sont au complet. Reviens demain ! | `notice.capped` |  |  |
| See my rewards | Voir mes récompenses | `notice.see` |  |  |
| OK | OK | `notice.close` |  |  |
| Anchor sticker | Autocollant ancre | `items.anchor` |  |  |
| Seashell sticker | Autocollant coquillage | `items.shell` |  |  |
| Lighthouse sticker | Autocollant phare | `items.lighthouse` |  |  |
| Bronze medal | Médaille de bronze | `items.bronze-medal` |  |  |
| Compass sticker | Autocollant boussole | `items.compass` |  |  |
| Ship's wheel sticker | Autocollant gouvernail | `items.ships-wheel` |  |  |
| Silver medal | Médaille d’argent | `items.silver-medal` |  |  |
| Sailboat sticker | Autocollant voilier | `items.sailboat` |  |  |
| Treasure chest sticker | Autocollant coffre au trésor | `items.treasure-chest` |  |  |
| Gold medal | Médaille d’or | `items.gold-medal` |  |  |

### Settings page

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| Settings | Réglages | `title` |  |  |
| Settings | Réglages | `link` |  |  |
| Back to the start page | Retour à l’accueil | `back` |  |  |
| Language | Langue | `language.label` |  |  |
| The whole app switches at once. We remember your choice, also on other devices. | Toute l’appli change de langue d’un coup. Nous retenons ton choix, aussi sur tes autres appareils. | `language.hint` |  |  |
| Saved. SkillQuest is now in English. | C’est enregistré. SkillQuest est maintenant en français. | `language.saved` |  |  |
| We switched the language, but couldn't save it. Try again in a moment. | Nous avons changé la langue, mais pas pu l’enregistrer. Réessaie dans un instant. | `language.notSaved` |  |  |

### First-time setup page (adults)

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| Create the grown-up account | Créer le compte adulte | `title` |  |  |
| Type the setup code you were sent. Then choose a username and a PIN for yourself. You use them to sign in as the grown-up. | Tapez le code de configuration que vous avez reçu. Choisissez ensuite un nom d’utilisateur et un code PIN pour vous. Vous les utiliserez pour vous connecter en tant qu’adulte. | `intro` |  |  |
| Forgot your PIN? Type the new code you were sent and your username, then choose a new PIN. You are then signed out on every other device. | Code PIN oublié ? Tapez le nouveau code que vous avez reçu et votre nom d’utilisateur, puis choisissez un nouveau code PIN. Vous serez alors déconnecté sur tous vos autres appareils. | `recover` |  |  |
| Setup code | Code de configuration | `code` |  |  |
| 12 letters and numbers, for example ABCD-EFGH-JKMN. | 12 lettres et chiffres, par exemple ABCD-EFGH-JKMN. | `codeHint` |  |  |
| The code has 12 letters and numbers, for example ABCD-EFGH-JKMN. | Le code a 12 lettres et chiffres, par exemple ABCD-EFGH-JKMN. | `codeInvalid` |  |  |
| Username | Nom d’utilisateur | `username` |  |  |
| A nickname, not your real name: 3 to 20 letters (a-z), numbers, - or _. | Un pseudo, pas votre vrai nom : 3 à 20 lettres (a-z), chiffres, - ou _. | `usernameHint` |  |  |
| Use 3 to 20 letters (a-z), numbers, - or _. | Utilisez 3 à 20 lettres (a-z), chiffres, - ou _. | `usernameInvalid` |  |  |
| PIN | Code PIN | `pin` |  |  |
| 6 to 8 numbers. Use a different PIN than the children. | 6 à 8 chiffres. Utilisez un autre code PIN que celui des enfants. | `pinHint` |  |  |
| Your PIN must be 6 to 8 numbers. | Votre code PIN doit avoir 6 à 8 chiffres. | `pinInvalid` |  |  |
| Type the PIN again | Retapez le code PIN | `pinConfirm` |  |  |
| So we know you typed it right. | Pour vérifier que vous l’avez bien tapé. | `pinConfirmHint` |  |  |
| The two PINs are not the same. Type them again. | Les deux codes PIN ne sont pas identiques. Retapez-les. | `pinMismatch` |  |  |
| Save and sign in | Enregistrer et se connecter | `submit` |  |  |

### Game: Tell the time

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| Tell the time | Lire l’heure | `title` |  |  |
| Read the clock and pick the right time. | Lis l’horloge et choisis la bonne heure. | `description` |  |  |
| Analog clock | Horloge à aiguilles | `clock.label` |  |  |
| hour | heures | `clock.hourHand` |  |  |
| minutes | minutes | `clock.minuteHand` |  |  |
| What time is it? | Quelle heure est-il ? | `question` |  |  |
| Question {{n}} of {{total}} | Question {{n}} sur {{total}} | `progress` |  |  |
| Level {{level}} | Niveau {{level}} | `level` |  |  |
| Choose the time | Choisis l’heure | `options` |  |  |
| Right! | C’est juste ! | `feedback.right` |  |  |
| Not quite. | Pas tout à fait. | `feedback.wrong` |  |  |
| The right answer is: {{time}} | La bonne réponse est : {{time}} | `feedback.answer` |  |  |
| Take your time. Look at the short hand first. | Prends ton temps. Regarde d’abord la petite aiguille. | `feedback.nudge` |  |  |
| Let's try this one again | On réessaie celle-ci | `retry` |  |  |
| {{n}} in a row! | {{n}} d’affilée ! | `streak` |  |  |
| whole hours | les heures pile | `levelName.1` |  |  |
| half hours | les demi-heures | `levelName.2` |  |  |
| quarter hours | les quarts d’heure | `levelName.3` |  |  |
| five-minute times | les heures de cinq en cinq minutes | `levelName.4` |  |  |
| every minute | toutes les minutes | `levelName.5` |  |  |
| How to read it | Comment lire l’heure | `why.title` |  |  |
| The short hand shows the hour. | La petite aiguille montre l’heure. | `why.hourHand` |  |  |
| The long hand shows the minutes. | La grande aiguille montre les minutes. | `why.minuteHand` |  |  |
| It points at {{hour}}. | Elle pointe sur le {{hour}}. | `why.hour.on` |  |  |
| It is between {{hour}} and {{next}}, closer to {{hour}}. | Elle est entre le {{hour}} et le {{next}}, plus près du {{hour}}. | `why.hour.nearStart` |  |  |
| It is halfway between {{hour}} and {{next}}. | Elle est à mi-chemin entre le {{hour}} et le {{next}}. | `why.hour.middle` |  |  |
| It is between {{hour}} and {{next}}, closer to {{next}}. | Elle est entre le {{hour}} et le {{next}}, plus près du {{next}}. | `why.hour.nearEnd` |  |  |
| It points straight up at 12. | Elle pointe tout en haut, sur le 12. | `why.minute.top` |  |  |
| It points at {{number}}. | Elle pointe sur le {{number}}. | `why.minute.on` |  |  |
| It is between {{from}} and {{to}}. | Elle est entre le {{from}} et le {{to}}. | `why.minute.between` |  |  |
| When the long hand is on 12, it is a whole hour. We say {{time}}. | Quand la grande aiguille est sur le 12, c’est l’heure pile. On dit {{time}}. | `why.rule.oclock` |  |  |
| The long hand has gone {{count}} minute past the 12. We say {{time}}. | La grande aiguille a avancé de {{count}} minute après le 12. On dit {{time}}. | `why.rule.past_one` |  |  |
| The long hand has gone {{count}} minutes past the 12. We say {{time}}. | La grande aiguille a avancé de {{count}} minutes après le 12. On dit {{time}}. | `why.rule.past_other` |  |  |
| The long hand on 3 means a quarter of an hour has gone. We say {{time}}. | La grande aiguille sur le 3 veut dire qu’un quart d’heure est passé. On dit {{time}}. | `why.rule.quarterPast` |  |  |
| The long hand is {{count}} minute before the 6, which is half past. We say {{time}}. | La grande aiguille est à {{count}} minute avant le 6, la demie. On dit {{time}}. | `why.rule.toHalf_one` |  |  |
| The long hand is {{count}} minutes before the 6, which is half past. We say {{time}}. | La grande aiguille est à {{count}} minutes avant le 6, la demie. On dit {{time}}. | `why.rule.toHalf_other` |  |  |
| The long hand on 6 means half an hour has gone. We say {{time}}. | La grande aiguille sur le 6 veut dire qu’une demi-heure est passée. On dit {{time}}. | `why.rule.half` |  |  |
| The long hand is {{count}} minute after the 6, which is half past. We say {{time}}. | La grande aiguille est à {{count}} minute après le 6, la demie. On dit {{time}}. | `why.rule.pastHalf_one` |  |  |
| The long hand is {{count}} minutes after the 6, which is half past. We say {{time}}. | La grande aiguille est à {{count}} minutes après le 6, la demie. On dit {{time}}. | `why.rule.pastHalf_other` |  |  |
| The long hand on 9 means a quarter of an hour is left until the next hour. We say {{time}}. | La grande aiguille sur le 9 veut dire qu’il reste un quart d’heure avant l’heure suivante. On dit {{time}}. | `why.rule.quarterTo` |  |  |
| The long hand needs {{count}} more minute to reach the 12. We say {{time}}. | Il manque encore {{count}} minute à la grande aiguille pour arriver au 12. On dit {{time}}. | `why.rule.to_one` |  |  |
| The long hand needs {{count}} more minutes to reach the 12. We say {{time}}. | Il manque encore {{count}} minutes à la grande aiguille pour arriver au 12. On dit {{time}}. | `why.rule.to_other` |  |  |
| Got it | J’ai compris | `why.gotIt` |  |  |
| Next | Suivant | `next` |  |  |
| See my result | Voir mon résultat | `finish` |  |  |
| You got {{correct}} of {{total}} | Tu as {{correct}} sur {{total}} | `result.title` |  |  |
| +{{xp}} XP | +{{xp}} XP | `result.xp` |  |  |
| +{{xp}} XP, including +{{bonus}} streak bonus | +{{xp}} XP, dont +{{bonus}} de bonus de série | `result.xpBonus` |  |  |
| {{n}} of {{max}} stars | {{n}} étoiles sur {{max}} | `result.stars` |  |  |
| Good practice! Try again? | Bel entraînement ! On recommence ? | `result.tryAgain` |  |  |
| {{xp}} XP | {{xp}} XP | `result.totalXp` |  |  |
| Level up! You are now on level {{level}}. | Niveau supérieur ! Tu es maintenant au niveau {{level}}. | `result.levelUp` |  |  |
| Great round! One more like that and you reach level {{level}}. | Super manche ! Encore une comme ça et tu passes au niveau {{level}}. | `result.oneMore` |  |  |
| Great round! You are on the top level. | Super manche ! Tu es au plus haut niveau. | `result.top` |  |  |
| You stay on level {{level}}. Keep practising! | Tu restes au niveau {{level}}. Continue à t’entraîner ! | `result.stay` |  |  |
| Let's practise {{what}} a bit more. You're on level {{level}} now, and you keep all your XP. | Entraînons-nous encore un peu sur {{what}}. Tu es au niveau {{level}} maintenant, et tu gardes tous tes XP. | `result.down` |  |  |
| Good practice! Let's keep going. | Bel entraînement ! On continue. | `result.floor` |  |  |
| Let's practise these again | Entraînons-nous encore sur celles-ci | `result.practise` |  |  |
| {{words}} ({{digits}}) | {{words}} ({{digits}}) | `result.wrongTime` |  |  |
| You learned {{count}} tricky time! | Tu as appris {{count}} heure difficile ! | `result.learned_one` |  |  |
| You learned {{count}} tricky times! | Tu as appris {{count}} heures difficiles ! | `result.learned_other` |  |  |
| Saving your result… | Enregistrement de ton résultat… | `result.saving` |  |  |
| We couldn't save your result. | Nous n’avons pas pu enregistrer ton résultat. | `result.error` |  |  |
| Try again | Réessayer | `result.retry` |  |  |
| Play again | Rejouer | `result.again` |  |  |
| Back to the start page | Retour à l’accueil | `result.home` |  |  |
| Top level! | Plus haut niveau ! | `goal.top` |  |  |
| One more round with {{good}} of 10 to reach level {{level}} | Encore une manche avec {{good}} sur 10 pour atteindre le niveau {{level}} | `goal.oneMore` |  |  |
| Get {{good}} of 10 two rounds in a row to reach level {{level}} | Obtiens {{good}} sur 10 deux manches d’affilée pour atteindre le niveau {{level}} | `goal.rounds` |  |  |

### Game: Math

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| Math | Maths | `title` |  |  |
| Add and take away. Find the right number. | Additionne et soustrais. Trouve le bon nombre. | `description` |  |  |
| What is the answer? | Quel est le résultat ? | `question.result` |  |  |
| Which number is missing? | Quel nombre manque ? | `question.missing` |  |  |
| plus | plus | `say.plus` |  |  |
| minus | moins | `say.minus` |  |  |
| equals | égale | `say.equals` |  |  |
| what number | quel nombre | `say.blank` |  |  |
| Question {{n}} of {{total}} | Question {{n}} sur {{total}} | `progress` |  |  |
| Level {{level}} | Niveau {{level}} | `level` |  |  |
| Choose the answer | Choisis la réponse | `options` |  |  |
| Right! | C’est juste ! | `feedback.right` |  |  |
| Not quite. | Pas tout à fait. | `feedback.wrong` |  |  |
| The right answer is {{answer}}. | La bonne réponse est {{answer}}. | `feedback.answer` |  |  |
| Almost! Let's work it out together. | Presque ! Cherchons ensemble. | `otto.wrong.1` |  |  |
| Good try! Let's make ten. | Bel essai ! Faisons dix. | `otto.wrong.2` |  |  |
| Nearly there! Let's look at it step by step. | Tu y es presque ! Regardons étape par étape. | `otto.wrong.3` |  |  |
| {{n}} in a row! | {{n}} d’affilée ! | `streak` |  |  |
| adding up to 10 | les additions jusqu’à 10 | `levelName.1` |  |  |
| taking away within 10 | les soustractions jusqu’à 10 | `levelName.2` |  |  |
| adding past 10 | les additions qui passent la dizaine | `levelName.3` |  |  |
| taking away past 10 | les soustractions qui passent la dizaine | `levelName.4` |  |  |
| mixed problems | les calculs mélangés | `levelName.5` |  |  |
| How to think | Comment réfléchir | `why.title` |  |  |
| First make ten: {{a}} + {{need}} = 10. Then add the rest: 10 + {{rest}} = {{c}}. | D’abord, fais dix : {{a}} + {{need}} = 10. Puis ajoute le reste : 10 + {{rest}} = {{c}}. | `why.makeTenAdd` |  |  |
| First go down to ten: {{a}} − {{down}} = 10. Then take away the rest: 10 − {{rest}} = {{c}}. | D’abord, descends à dix : {{a}} − {{down}} = 10. Puis enlève le reste : 10 − {{rest}} = {{c}}. | `why.makeTenSub` |  |  |
| Start at {{from}} and count on {{steps}}: {{seq}}. | Pars de {{from}} et avance de {{steps}} : {{seq}}. | `why.countOn` |  |  |
| Start at {{from}} and count back {{steps}}: {{seq}}. | Pars de {{from}} et recule de {{steps}} : {{seq}}. | `why.countBack` |  |  |
| In {{shown}}, turn it round and add. | Dans {{shown}}, retourne le calcul et additionne. | `why.missingAdd` |  |  |
| In {{shown}}, turn it round and take away. | Dans {{shown}}, retourne le calcul et soustrais. | `why.missingSub` |  |  |
| Got it | J’ai compris | `why.gotIt` |  |  |
| Next | Suivant | `next` |  |  |
| See my result | Voir mon résultat | `finish` |  |  |
| You got {{correct}} of {{total}} | Tu as {{correct}} sur {{total}} | `result.title` |  |  |
| +{{xp}} XP | +{{xp}} XP | `result.xp` |  |  |
| +{{xp}} XP, including +{{bonus}} streak bonus | +{{xp}} XP, dont +{{bonus}} de bonus de série | `result.xpBonus` |  |  |
| {{n}} of {{max}} stars | {{n}} étoiles sur {{max}} | `result.stars` |  |  |
| Good practice! Try again? | Bel entraînement ! On recommence ? | `result.tryAgain` |  |  |
| {{xp}} XP | {{xp}} XP | `result.totalXp` |  |  |
| Level up! You are now on level {{level}}. | Niveau supérieur ! Tu es maintenant au niveau {{level}}. | `result.levelUp` |  |  |
| Great round! One more like that and you reach level {{level}}. | Super manche ! Encore une comme ça et tu passes au niveau {{level}}. | `result.oneMore` |  |  |
| Great round! You are on the top level. | Super manche ! Tu es au plus haut niveau. | `result.top` |  |  |
| You stay on level {{level}}. Keep practising! | Tu restes au niveau {{level}}. Continue à t’entraîner ! | `result.stay` |  |  |
| Let's practise {{what}} a bit more. You're on level {{level}} now, and you keep all your XP. | Entraînons-nous encore un peu sur {{what}}. Tu es au niveau {{level}} maintenant, et tu gardes tous tes XP. | `result.down` |  |  |
| Good practice! Let's keep going. | Bel entraînement ! On continue. | `result.floor` |  |  |
| Saving your result… | Enregistrement de ton résultat… | `result.saving` |  |  |
| We couldn't save your result. | Nous n’avons pas pu enregistrer ton résultat. | `result.error` |  |  |
| Try again | Réessayer | `result.retry` |  |  |
| Play again | Rejouer | `result.again` |  |  |
| Back to the start page | Retour à l’accueil | `result.home` |  |  |
| Top level! | Plus haut niveau ! | `goal.top` |  |  |
| One more round with {{good}} of 10 to reach level {{level}} | Encore une manche avec {{good}} sur 10 pour atteindre le niveau {{level}} | `goal.oneMore` |  |  |
| Get {{good}} of 10 two rounds in a row to reach level {{level}} | Obtiens {{good}} sur 10 deux manches d’affilée pour atteindre le niveau {{level}} | `goal.rounds` |  |  |

### Game: Math, times tables and division (ENH-0038, added later)

In "56 : 8" the colon is the division sign, as in French schools.

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| Do sums and find the right number. | Calcule et trouve le bon nombre. | `description` (new wording) |  |  |
| times | fois | `say.times` |  |  |
| divided by | divisé par | `say.dividedBy` |  |  |
| the 2, 5 and 10 times tables | les tables de 2, 5 et 10 | `levelName.6` |  |  |
| the times tables from 1 to 10 | les tables de multiplication de 1 à 10 | `levelName.7` |  |  |
| dividing | les divisions | `levelName.8` |  |  |
| {{a}} × {{b}} means {{b}} added {{a}} times. | {{a}} × {{b}}, c’est {{b}} additionné {{a}} fois. | `why.timesAdd` |  |  |
| 1 × {{b}} is just one {{b}}. | 1 × {{b}}, c’est simplement {{b}} une fois. | `why.timesOne` |  |  |
| Which number times {{b}} makes {{a}}? {{q}} × {{b}} = {{a}}, so {{a}} : {{b}} = {{q}}. | Quel nombre multiplié par {{b}} donne {{a}} ? {{q}} × {{b}} = {{a}}, donc {{a}} : {{b}} = {{q}}. | `why.divide` |  |  |

### Music and sound switches (ENH-0030)

Two buttons at the top of the page. Each shows its name and whether it is on or off, for
example "Musique · Non". Is "Oui"/"Non" natural here, or would "activée"/"désactivée" (or
something else) be better? The same word is used for both buttons ("Musique" and "Sons").

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| Sound (name of the group of two buttons, read by screen readers) | Son | `common:sound.label` |  |  |
| Music | Musique | `common:sound.music` |  |  |
| Sounds (sound effects) | Sons | `common:sound.sounds` |  |  |
| On | Oui | `common:sound.on` |  |  |
| Off | Non | `common:sound.off` |  |  |
| Music and sounds (heading on the settings page) | Musique et sons | `settings:sound.title` |  |  |

## Sprint 04

### Ask for an account (ENH-0006)

A kid without an account taps "Pas de compte ? Demande-en un" on the sign-in page and fills in a short form.

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| No account? Ask for one | Pas de compte ? Demande-en un | `auth:login.askAccount` |  |  |
| Ask for an account | Demander un compte | `auth:request.title` |  |  |
| Choose a nickname and a PIN. A grown-up must say yes before you can sign in. | Choisis un pseudo et un code PIN. Un adulte doit dire oui avant que tu puisses te connecter. | `auth:request.intro` |  |  |
| Nickname | Pseudo | `auth:request.username` |  |  |
| Use a nickname, not your real name: 3 to 20 letters (a-z), numbers, - or _. | Utilise un pseudo, pas ton vrai nom : 3 à 20 lettres (a-z), chiffres, - ou _. | `auth:request.usernameHint` |  |  |
| Use 3 to 20 letters (a-z), numbers, - or _. | Utilise 3 à 20 lettres (a-z), chiffres, - ou _. | `auth:request.usernameInvalid` |  |  |
| That nickname is taken. Pick another one. | Ce pseudo est déjà pris. Choisis-en un autre. | `auth:request.usernameTaken` |  |  |
| Your secret code: 4 to 8 numbers. | Ton code secret : 4 à 8 chiffres. | `auth:request.pinHint` |  |  |
| Your PIN must be 4 to 8 numbers. | Ton code PIN doit avoir 4 à 8 chiffres. | `auth:request.pinInvalid` |  |  |
| Type the PIN again | Tape le code PIN encore une fois | `auth:request.pinConfirm` |  |  |
| So we know you typed it right. | Pour être sûr que tu l’as bien tapé. | `auth:request.pinConfirmHint` |  |  |
| The two PINs are not the same. Type them again. | Les deux codes PIN ne sont pas pareils. Tape-les encore une fois. | `auth:request.pinMismatch` |  |  |
| Language | Langue | `auth:request.language` |  |  |
| Send request | Envoyer la demande | `auth:request.submit` |  |  |
| Your request was sent. A grown-up must approve it before you can sign in. | Ta demande est envoyée. Un adulte doit l’accepter avant que tu puisses te connecter. | `auth:request.sent` |  |  |
| Back to sign-in | Retour à la connexion | `auth:request.back` |  |  |
| You have sent many requests. Wait {{count}} minute and try again. | Tu as envoyé beaucoup de demandes. Attends {{count}} minute et réessaie. | `auth:request.tooMany_one` |  |  |
| You have sent many requests. Wait {{count}} minutes and try again. | Tu as envoyé beaucoup de demandes. Attends {{count}} minutes et réessaie. | `auth:request.tooMany_other` |  |  |
| Too many requests are waiting. Ask a grown-up. | Trop de demandes sont en attente. Demande à un adulte. | `common:errors.REQUESTS_FULL` |  |  |

### Account requests in the admin console (ENH-0009, adults only)

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| Requests ({{count}}) | Demandes ({{count}}) | `admin:requests.title` |  |  |
| Kids who asked for an account. Approve to create the account with the PIN they chose. | Les enfants qui ont demandé un compte. Accepte pour créer le compte avec le code PIN qu’ils ont choisi. | `admin:requests.intro` |  |  |
| Loading requests... | Chargement des demandes... | `admin:requests.loading` |  |  |
| No requests waiting. | Aucune demande en attente. | `admin:requests.empty` |  |  |
| Language | Langue | `admin:requests.language` |  |  |
| Asked | Demandé | `admin:requests.asked` |  |  |
| Approve | Accepter | `admin:requests.approve` |  |  |
| Approve {{name}} | Accepter {{name}} | `admin:requests.approveLabel` |  |  |
| Reject | Refuser | `admin:requests.reject` |  |  |
| Reject {{name}} | Refuser {{name}} | `admin:requests.rejectLabel` |  |  |
| {{name}} can now sign in. | {{name}} peut maintenant se connecter. | `admin:requests.approved` |  |  |
| The request from {{name}} was removed. | La demande de {{name}} a été supprimée. | `admin:requests.rejected` |  |  |
| That request was already handled. The list is up to date now. | Cette demande a déjà été traitée. La liste est à jour maintenant. | `admin:requests.gone` |  |  |
| Someone already has the name {{name}}. Reject this request; the kid can ask again with another nickname. | Quelqu’un a déjà le nom {{name}}. Refuse cette demande ; l’enfant peut redemander avec un autre pseudo. | `admin:requests.taken` |  |  |
| Reject the request from {{name}}? | Refuser la demande de {{name}} ? | `admin:requests.rejectTitle` |  |  |
| {{name}} will not get an account. They can ask again. | {{name}} n’aura pas de compte. Il ou elle peut redemander. | `admin:requests.rejectBody` |  |  |
| Yes, reject | Oui, refuser | `admin:requests.rejectConfirm` |  |  |
| Cancel | Annuler | `admin:requests.rejectCancel` |  |  |

### Game: World trip, Europe capitals (ENH-0045)

Questions avoid "de la / du / des" before a country. Checker questions: (1) Do "{{country}} : quelle est sa capitale ?" and "c’est la capitale de ce pays : {{country}}" read naturally, or should we store "de la France / du Portugal / des Pays-Bas" per country? (2) Kyiv or Kiev? (3) Biélorussie or Bélarus? (4) Tchéquie or République tchèque? (5) Chișinău with the accents, or Chisinau? (6) "Vatican" for the country (ICU says "État de la Cité du Vatican")? The shared game lines (Next, result screen, levels) are the same as in Math.

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| World trip | Le tour du monde | `app.world-trip:title` |  |  |
| Travel through Europe: countries and capitals. | Voyage à travers l’Europe : pays et capitales. | `app.world-trip:description` |  |  |
| What is the capital of {{country}}? | {{country}} : quelle est sa capitale ? | `app.world-trip:question.capitalOf` |  |  |
| {{capital}} is the capital of ...? | {{capital}} est la capitale de quel pays ? | `app.world-trip:question.countryOf` |  |  |
| Choose the answer | Choisis la réponse | `app.world-trip:options` |  |  |
| Right! | C’est juste ! | `app.world-trip:feedback.right` |  |  |
| Not quite. | Pas tout à fait. | `app.world-trip:feedback.wrong` |  |  |
| The right answer is {{answer}}. | La bonne réponse est {{answer}}. | `app.world-trip:feedback.answer` |  |  |
| New place, new name. Let's remember it! | Nouveau pays, nouveau nom. Retenons-le ! | `app.world-trip:otto.wrong.1` |  |  |
| Good try! Now you learn two places at once. | Bel essai ! Tu apprends deux endroits d’un coup. | `app.world-trip:otto.wrong.2` |  |  |
| Almost! Let's look at the card together. | Presque ! Regardons la fiche ensemble. | `app.world-trip:otto.wrong.3` |  |  |
| the north and the big countries | le Nord et les grands pays | `app.world-trip:levelName.1` |  |  |
| central and southern Europe | le centre et le sud | `app.world-trip:levelName.2` |  |  |
| the east and the Balkans | l’Est et les Balkans | `app.world-trip:levelName.3` |  |  |
| all of Europe | toute l’Europe | `app.world-trip:levelName.4` |  |  |
| Northern Europe | Europe du Nord | `app.world-trip:region.N` |  |  |
| Western Europe | Europe de l’Ouest | `app.world-trip:region.W` |  |  |
| Southern Europe | Europe du Sud | `app.world-trip:region.S` |  |  |
| Eastern Europe | Europe de l’Est | `app.world-trip:region.E` |  |  |
| Remember | À retenir | `app.world-trip:why.title` |  |  |
| {{capital}} is the capital of {{country}}, in {{region}}. | {{capital}} est la capitale de ce pays : {{country}} ({{region}}). | `app.world-trip:why.fact` |  |  |
| You picked {{capital}}: that is the capital of {{country}}. | Tu as choisi {{capital}} : c’est la capitale de ce pays : {{country}}. | `app.world-trip:why.pickedCapital` |  |  |
| You picked {{country}}: its capital is {{capital}}. | Tu as choisi {{country}} : sa capitale est {{capital}}. | `app.world-trip:why.pickedCountry` |  |  |
| {{a}} and {{b}} are easy to mix up. | On confond facilement {{a}} et {{b}}. | `app.world-trip:why.mixUp` |  |  |
| Country → Capital | Pays → Capitale | `app.world-trip:why.card` |  |  |
| Got it | J’ai compris | `app.world-trip:why.gotIt` |  |  |

#### Countries and capitals (45; LU, MC, SM, VA get no capital question)

| Code | English | French | OK? | Better wording |
|---|---|---|---|---|
| AL | Albania – Tirana | Albanie – Tirana |  |  |
| AD | Andorra – Andorra la Vella | Andorre – Andorre-la-Vieille |  |  |
| AT | Austria – Vienna | Autriche – Vienne |  |  |
| BY | Belarus – Minsk | Biélorussie – Minsk |  |  |
| BE | Belgium – Brussels | Belgique – Bruxelles |  |  |
| BA | Bosnia and Herzegovina – Sarajevo | Bosnie-Herzégovine – Sarajevo |  |  |
| BG | Bulgaria – Sofia | Bulgarie – Sofia |  |  |
| HR | Croatia – Zagreb | Croatie – Zagreb |  |  |
| CY | Cyprus – Nicosia | Chypre – Nicosie |  |  |
| CZ | Czechia – Prague | Tchéquie – Prague |  |  |
| DK | Denmark – Copenhagen | Danemark – Copenhague |  |  |
| EE | Estonia – Tallinn | Estonie – Tallinn |  |  |
| FI | Finland – Helsinki | Finlande – Helsinki |  |  |
| FR | France – Paris | France – Paris |  |  |
| DE | Germany – Berlin | Allemagne – Berlin |  |  |
| GR | Greece – Athens | Grèce – Athènes |  |  |
| HU | Hungary – Budapest | Hongrie – Budapest |  |  |
| IS | Iceland – Reykjavik | Islande – Reykjavik |  |  |
| IE | Ireland – Dublin | Irlande – Dublin |  |  |
| IT | Italy – Rome | Italie – Rome |  |  |
| LV | Latvia – Riga | Lettonie – Riga |  |  |
| LI | Liechtenstein – Vaduz | Liechtenstein – Vaduz |  |  |
| LT | Lithuania – Vilnius | Lituanie – Vilnius |  |  |
| LU | Luxembourg – Luxembourg | Luxembourg – Luxembourg |  |  |
| MT | Malta – Valletta | Malte – La Valette |  |  |
| MD | Moldova – Chișinău | Moldavie – Chișinău |  |  |
| MC | Monaco – Monaco | Monaco – Monaco |  |  |
| ME | Montenegro – Podgorica | Monténégro – Podgorica |  |  |
| NL | Netherlands – Amsterdam | Pays-Bas – Amsterdam |  |  |
| MK | North Macedonia – Skopje | Macédoine du Nord – Skopje |  |  |
| NO | Norway – Oslo | Norvège – Oslo |  |  |
| PL | Poland – Warsaw | Pologne – Varsovie |  |  |
| PT | Portugal – Lisbon | Portugal – Lisbonne |  |  |
| RO | Romania – Bucharest | Roumanie – Bucarest |  |  |
| RU | Russia – Moscow | Russie – Moscou |  |  |
| SM | San Marino – San Marino | Saint-Marin – Saint-Marin |  |  |
| RS | Serbia – Belgrade | Serbie – Belgrade |  |  |
| SK | Slovakia – Bratislava | Slovaquie – Bratislava |  |  |
| SI | Slovenia – Ljubljana | Slovénie – Ljubljana |  |  |
| ES | Spain – Madrid | Espagne – Madrid |  |  |
| SE | Sweden – Stockholm | Suède – Stockholm |  |  |
| CH | Switzerland – Bern | Suisse – Berne |  |  |
| UA | Ukraine – Kyiv | Ukraine – Kyiv |  |  |
| GB | United Kingdom – London | Royaume-Uni – Londres |  |  |
| VA | Vatican City – Vatican City | Vatican – Cité du Vatican |  |  |

### Reward XP full for today (ENH-0043)

Replaces `notice.capped` ("Reviens demain !") in the My rewards table above. The long line shows
once, on the round that fills today's reward XP; later rounds that day show the short one.

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| You have collected all your reward XP for today! New rewards start again tomorrow. You can still play and level up. | Tu as gagné tous tes XP de récompense pour aujourd’hui ! De nouvelles récompenses t’attendent demain. Tu peux continuer à jouer et monter de niveau. | `rewards:notice.capFull` |  |  |
| Reward XP is full for today. Game XP and levels still count. | Les XP de récompense sont au complet pour aujourd’hui. Les XP du jeu et les niveaux comptent toujours. | `rewards:notice.capShort` |  |  |

### Too fast to count, on every game's result screen (ENH-0037)

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| 1 answer was too fast to count. Look carefully before you tap! | 1 réponse était trop rapide et n’a pas compté. Regarde bien avant de toucher ! | `apps:result.tooFast_one` |  |  |
| 3 answers were too fast to count. Look carefully before you tap! | 3 réponses étaient trop rapides et n’ont pas compté. Regarde bien avant de toucher ! | `apps:result.tooFast_other` |  |  |

### Game: Math, within 100 and 1000 (ENH-0039)

Shown after a wrong answer, above a line such as "47 + 28 = 40 + 20 + 7 + 8 = 60 + 15 = 75".

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| adding and taking away up to 100 | les additions et soustractions jusqu’à 100 | `levelName.9` |  |  |
| carrying and borrowing up to 100 | les additions et soustractions avec retenue jusqu’à 100 | `levelName.10` |  |  |
| adding and taking away up to 1000 | les additions et soustractions jusqu’à 1000 | `levelName.11` |  |  |
| Add the tens and the ones on their own, then put them together. | Additionne séparément les dizaines et les unités, puis ajoute les résultats. | `why.splitAdd` |  |  |
| Add the hundreds, the tens and the ones on their own, then put them together. | Additionne séparément les centaines, les dizaines et les unités, puis ajoute les résultats. | `why.splitAdd3` |  |  |
| Take away the tens first, then the ones. | Enlève d’abord les dizaines, puis les unités. | `why.splitSub` |  |  |
| Take away the hundreds first, then the tens, then the ones. | Enlève d’abord les centaines, puis les dizaines, puis les unités. | `why.splitSub3` |  |  |

### Pattern hunt (ENH-0046)

A new game: the kid sees 5 numbers (or shapes) and picks what comes next. After a wrong answer
"Comment réfléchir" shows the jumps (`+3 +3 +3`), one rule sentence and a sum. Buttons, result
screen and levels reuse the Maths wording (already checked). Rows marked * are new wording that
was not in the item's table: please check them first.

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| Pattern hunt | Chasse aux suites | `app.pattern-hunt:title` |  |  |
| Find what comes next in the pattern. | Trouve ce qui vient ensuite dans la suite. | `app.pattern-hunt:description` |  |  |
| What comes next? | Qu’est-ce qui vient ensuite ? | `app.pattern-hunt:question` |  |  |
| * The pattern | La suite | `app.pattern-hunt:say.sequence` |  |  |
| what comes next | ce qui vient ensuite | `app.pattern-hunt:say.next` |  |  |
| circle | cercle | `app.pattern-hunt:shape.circle` |  |  |
| square | carré | `app.pattern-hunt:shape.square` |  |  |
| triangle | triangle | `app.pattern-hunt:shape.triangle` |  |  |
| star | étoile | `app.pattern-hunt:shape.star` |  |  |
| Look at the jumps between the numbers! | Regarde les sauts entre les nombres ! | `app.pattern-hunt:otto.jumps` |  |  |
| * Look for the part that repeats! | Cherche la partie qui se répète ! | `app.pattern-hunt:otto.repeat` |  |  |
| counting up | les suites qui montent | `app.pattern-hunt:levelName.1` |  |  |
| up and down | les suites qui montent et qui descendent | `app.pattern-hunt:levelName.2` |  |  |
| times and squares | les multiplications et les carrés | `app.pattern-hunt:levelName.3` |  |  |
| changing jumps | les sauts qui changent | `app.pattern-hunt:levelName.4` |  |  |
| mixed and tricky | les suites mélangées et difficiles | `app.pattern-hunt:levelName.5` |  |  |
| * The pattern with the jumps between the numbers | La suite avec les sauts entre les nombres | `app.pattern-hunt:why.jumps` |  |  |
| * The pattern cut into the part that repeats | La suite coupée en morceaux qui se répètent | `app.pattern-hunt:why.blocks` |  |  |
| Each number is {{d}} more than the one before. | Chaque nombre vaut {{d}} de plus que le précédent. | `app.pattern-hunt:rule.more` |  |  |
| Each number is {{d}} less than the one before. | Chaque nombre vaut {{d}} de moins que le précédent. | `app.pattern-hunt:rule.less` |  |  |
| Each number is {{r}} times the one before. | Chaque nombre vaut {{r}} fois le précédent. | `app.pattern-hunt:rule.times` |  |  |
| Each number is half of the one before. | Chaque nombre vaut la moitié du précédent. | `app.pattern-hunt:rule.half` |  |  |
| These are square numbers: a number times itself. | Ce sont des nombres carrés : un nombre multiplié par lui-même. | `app.pattern-hunt:rule.square` |  |  |
| The jumps take turns: +{{a}}, then −{{b}}. | Les sauts alternent : +{{a}}, puis −{{b}}. | `app.pattern-hunt:rule.alt` |  |  |
| The jump grows by 1 each time. | Le saut augmente de 1 à chaque fois. | `app.pattern-hunt:rule.grow` |  |  |
| Each number is the two before it added together. | Chaque nombre est la somme des deux précédents. | `app.pattern-hunt:rule.fib` |  |  |
| Each number is doubled, then 1 is added. | Chaque nombre est doublé, puis on ajoute 1. | `app.pattern-hunt:rule.dbl1` |  |  |
| The pattern repeats every {{n}} shapes. | Le motif se répète toutes les {{n}} formes. | `app.pattern-hunt:rule.repeats` |  |  |
| You added {{d}}. Here each number is multiplied. | Tu as ajouté {{d}}. Ici, chaque nombre est multiplié. | `app.pattern-hunt:mistake.added` |  |  |
| * You did the last jump again. Here the jumps change. | Tu as refait le dernier saut. Ici, les sauts changent. | `app.pattern-hunt:mistake.repeated` |  |  |

### Otto outfits on My rewards (ENH-0040)

Kids unlock outfits for Otto with reward XP and choose one on "Mes récompenses".

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| Striped scarf for Otto | Écharpe rayée pour Otto | `rewards:items.scarf` |  |  |
| Life ring for Otto | Bouée pour Otto | `rewards:items.life-ring` |  |  |
| Telescope for Otto | Longue-vue pour Otto | `rewards:items.telescope` |  |  |
| Captain's hat for Otto | Chapeau de capitaine pour Otto | `rewards:items.captain-hat` |  |  |
| Pirate hat for Otto | Chapeau de pirate pour Otto | `rewards:items.pirate-hat` |  |  |
| Otto's outfit | La tenue d’Otto | `rewards:outfit.title` |  |  |
| Unlock outfits on the track and choose what Otto wears. He wears it on the start page and in every game. | Débloque des tenues et choisis ce que porte Otto. Il la porte sur la page d’accueil et dans tous les jeux. | `rewards:outfit.hint` |  |  |
| Otto is wearing: {{name}} | Otto porte : {{name}} | `rewards:outfit.wearing` |  |  |
| Otto is wearing no outfit. | Otto ne porte pas de tenue. | `rewards:outfit.wearingNone` |  |  |
| No outfit | Sans tenue | `rewards:outfit.none` |  |  |
| Put on | Mettre | `rewards:outfit.putOn` |  |  |
| Put on: {{name}} | Mettre : {{name}} | `rewards:outfit.putOnName` |  |  |
| Take off | Enlever | `rewards:outfit.takeOff` |  |  |
| Take off: {{name}} | Enlever : {{name}} | `rewards:outfit.takeOffName` |  |  |
| Otto is wearing this | Sur Otto en ce moment | `rewards:outfit.worn` |  |  |
| Oops! Otto couldn't change his outfit. Try again. | Oups ! Otto n’a pas pu changer de tenue. Réessaie. | `rewards:outfit.error` |  |  |
| You have not unlocked that yet. Keep playing! | Tu ne l’as pas encore débloqué. Continue à jouer ! | `common:errors.NOT_UNLOCKED` |  |  |

### Back to menu (ENH-0053)

A "Back to menu" button above every game's title. Mid-round it first asks whether to leave (the
answers of an unfinished round are not saved). Norwegian, for reference: "Tilbake til menyen",
"Vil du avslutte runden?", "Hvis du går tilbake nå, blir ikke svarene i denne runden lagret.",
"Spill videre", "Ja, tilbake til menyen".

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| Back to menu | Retour au menu | `apps:leave.button` |  |  |
| Leave this round? | Quitter cette manche ? | `apps:leave.title` |  |  |
| If you go back now, your answers in this round will not be saved. | Si tu retournes au menu maintenant, tes réponses de cette manche ne seront pas enregistrées. | `apps:leave.text` |  |  |
| Keep playing | Continuer à jouer | `apps:leave.stay` |  |  |
| Yes, back to menu | Oui, retour au menu | `apps:leave.confirm` |  |  |

### Pattern hunt, level 6 "detective" (ENH-0047)

Shape-and-colour patterns and number patterns with a missing term in the middle. Colour and fill
words agree with the shape (`étoile` is feminine: `étoile bleue rayée`); the token name is
`{{shape}} {{colour}} {{fill}}`.

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| What is missing? | Qu’est-ce qui manque ? | `app.pattern-hunt:questionMissing` |  |  |
| what is missing (screen reader, the "?") | ce qui manque | `app.pattern-hunt:say.missing` |  |  |
| red / blue / green / yellow (masculine) | rouge / bleu / vert / jaune | `app.pattern-hunt:colour.m.*` |  |  |
| red / blue / green / yellow (feminine) | rouge / bleue / verte / jaune | `app.pattern-hunt:colour.f.*` |  |  |
| solid / striped / outline (masculine) | plein / rayé / en contour | `app.pattern-hunt:fill.m.*` |  |  |
| solid / striped / outline (feminine) | pleine / rayée / en contour | `app.pattern-hunt:fill.f.*` |  |  |
| red striped circle (example name) | cercle rouge rayé | `app.pattern-hunt:token` |  |  |
| red striped (colour row swatch) | rouge rayé | `app.pattern-hunt:look` |  |  |
| detective (level 6 name, in "Let's practise {{what}}") | les énigmes de détective | `app.pattern-hunt:levelName.6` |  |  |
| The pattern split into shape and colour | La suite découpée en forme et en couleur | `app.pattern-hunt:why.rows` |  |  |
| The shape repeats every {{n}} | La forme se répète toutes les {{n}} cases | `app.pattern-hunt:why.shapeRow` |  |  |
| The colour repeats every {{n}} | La couleur se répète toutes les {{n}} cases | `app.pattern-hunt:why.colourRow` |  |  |
| The jump on both sides of the gap must fit the rule. | Le saut doit suivre la règle des deux côtés du trou. | `app.pattern-hunt:why.gap` |  |  |
| Shape and colour each repeat on their own. | La forme et la couleur se répètent chacune à leur rythme. | `app.pattern-hunt:rule.own` |  |  |

### Sign-in and request pauses for the whole day (BUG-0038, sprint 05)

Shown when someone has tried too many wrong PINs for one nickname today. The request-form line
only shows for a pause longer than an hour (none today; kept for safety). The admin line shows in
the user list for the daily pause.

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| Too many tries today. Ask a grown-up to unlock your account, or try again tomorrow. | Trop d’essais aujourd’hui. Demande à un adulte de débloquer ton compte, ou réessaie demain. | `auth:login.lockedToday` |  |  |
| The request form is taking a break. Try again tomorrow, or ask a grown-up to make an account for you. | Le formulaire fait une pause. Réessaie demain, ou demande à un adulte de te créer un compte. | `auth:request.restingToday` |  |  |
| Locked ({{hours}} h) | Bloqué ({{hours}} h) | `admin:users.lockedHours` |  |  |

### Game: World trip, flags of Europe (ENH-0050)

Half of every World trip round is now about flags. After a wrong pick the game shows both flags and
lists their colours, e.g. "Irlande : vert, blanc, orange." Colour names stay masculine singular
(a list after a colon). Checker questions: (1) Does "{{country}} : quel est son drapeau ?" read
naturally (it avoids "de la / du / des")? (2) "bandes" or "rayures" for flag stripes? (3) Is
"emblème" the right word for a coat of arms on a flag, for 8-year-olds? Norwegian, for reference:
"Hvilket land har dette flagget?", "Hvilket flagg har {{country}}?", "Se på merket."

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| Travel through Europe: countries, capitals and flags. | Voyage à travers l’Europe : pays, capitales et drapeaux. | `app.world-trip:description` |  |  |
| Which country has this flag? | Quel pays a ce drapeau ? | `app.world-trip:question.flagToCountry` |  |  |
| Which is the flag of {{country}}? | {{country}} : quel est son drapeau ? | `app.world-trip:question.countryToFlag` |  |  |
| The right flag is number {{n}}. | Le bon drapeau est le numéro {{n}}. | `app.world-trip:feedback.answerFlag` |  |  |
| Flag {{n}} (name of a flag answer button, for screen readers) | Drapeau {{n}} | `app.world-trip:flag.option` |  |  |
| The flag to guess (the flag under the question, for screen readers) | Le drapeau à deviner | `app.world-trip:flag.toGuess` |  |  |
| Look at the order of the stripes. | Regarde l’ordre des bandes. | `app.world-trip:why.hint.order` |  |  |
| Look at the emblem. | Regarde l’emblème. | `app.world-trip:why.hint.emblem` |  |  |
| Look at the colours. | Regarde les couleurs. | `app.world-trip:why.hint.colours` |  |  |
| Look at which way the stripes go. | Regarde dans quel sens vont les bandes. | `app.world-trip:why.hint.direction` |  |  |
| Look at the shapes on the flag. | Regarde les formes sur le drapeau. | `app.world-trip:why.hint.pattern` |  |  |
| {{country}}: {{colours}}. | {{country}} : {{colours}}. | `app.world-trip:why.flagColours` |  |  |
| {{country}}: {{colours}}, with an emblem. | {{country}} : {{colours}}, avec un emblème. | `app.world-trip:why.flagColoursEmblem` |  |  |
| Right answer: (before the country, for screen readers) | Bonne réponse : | `app.world-trip:why.flagRight` |  |  |
| You picked: (before the country, for screen readers) | Tu as choisi : | `app.world-trip:why.flagPicked` |  |  |
| red / dark red / white / blue / light blue / green / yellow / black / orange | rouge / rouge foncé / blanc / bleu / bleu clair / vert / jaune / noir / orange | `app.world-trip:colour.*` |  |  |

### Fraction bakery (ENH-0044)

A new game: pizzas and bars cut into equal parts. The kid names the fraction that is coloured,
picks the picture for a fraction, says whether it is more or less than half, and compares two
fractions. A fraction is shown stacked (3 over 8); a screen reader says "3 sur 8". Buttons, result
screen and levels reuse the Maths wording (already checked). Rows marked * are new wording that
was not in the item's table: please check them first. In the item, "{{n}}/{{d}}" in the cut
sentence became {{fraction}} (drawn stacked). Open questions from the item: (1) "numérateur /
dénominateur" or "le nombre du haut / du bas" for kids 10-14? (2) Does a teacher read 3/8 as
"3 sur 8" or "trois huitièmes"?

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| Fraction bakery | La boulangerie des fractions | `app.fraction-bakery:title` |  |  |
| Cut pizzas and bars into slices and learn fractions. | Coupe des pizzas et des barres en parts et apprends les fractions. | `app.fraction-bakery:description` |  |  |
| What fraction is coloured? | Quelle fraction est coloriée ? | `app.fraction-bakery:question.name` |  |  |
| Which picture shows {{fraction}}? | Quelle image montre {{fraction}} ? | `app.fraction-bakery:question.pick` |  |  |
| More than half, less than half, or exactly half? | Plus de la moitié, moins de la moitié ou exactement la moitié ? | `app.fraction-bakery:question.half` |  |  |
| Which is bigger? | Laquelle est la plus grande ? | `app.fraction-bakery:question.compare` |  |  |
| {{n}} of {{d}} | {{n}} sur {{d}} | `app.fraction-bakery:say.fraction` |  |  |
| {{n}} of {{d}} equal slices are coloured. | {{n}} parts égales sur {{d}} sont coloriées. | `app.fraction-bakery:say.pizza` |  |  |
| * {{n}} of {{d}} equal pieces are coloured. | {{n}} parts égales sur {{d}} sont coloriées. | `app.fraction-bakery:say.bar` |  |  |
| * The two fractions | Les deux fractions | `app.fraction-bakery:say.pair` |  |  |
| * More than half | Plus de la moitié | `app.fraction-bakery:answer.more` |  |  |
| * Less than half | Moins de la moitié | `app.fraction-bakery:answer.less` |  |  |
| * Exactly half | Exactement la moitié | `app.fraction-bakery:answer.exactly` |  |  |
| They are the same. | Elles sont égales. | `app.fraction-bakery:answer.same` |  |  |
| * It is more than half. | C’est plus de la moitié. | `app.fraction-bakery:feedback.half.more` |  |  |
| * It is less than half. | C’est moins de la moitié. | `app.fraction-bakery:feedback.half.less` |  |  |
| * It is exactly half. | C’est exactement la moitié. | `app.fraction-bakery:feedback.half.exactly` |  |  |
| * {{fraction}} is bigger. | {{fraction}} est la plus grande. | `app.fraction-bakery:feedback.bigger` |  |  |
| Let's look at the slices together! | Regardons les parts ensemble ! | `app.fraction-bakery:otto.look` |  |  |
| * naming fractions | les noms des fractions | `app.fraction-bakery:levelName.1` |  |  |
| * finer slices and halves | les parts plus fines et la moitié | `app.fraction-bakery:levelName.2` |  |  |
| * comparing fractions | la comparaison des fractions | `app.fraction-bakery:levelName.3` |  |  |
| * Let's look at the slices | Regardons les parts | `app.fraction-bakery:why.title` |  |  |
| * Both as bars of the same length | Les deux en barres de même longueur | `app.fraction-bakery:why.bars` |  |  |
| * The pizza is cut into {{d}} equal slices. {{count}} is coloured, so it is {{fraction}}. | La pizza est coupée en {{d}} parts égales. {{count}} est coloriée, donc c’est {{fraction}}. | `app.fraction-bakery:why.cut.pizza_one` |  |  |
| * The pizza is cut into {{d}} equal slices. {{count}} are coloured, so it is {{fraction}}. | La pizza est coupée en {{d}} parts égales. {{count}} sont coloriées, donc c’est {{fraction}}. | `app.fraction-bakery:why.cut.pizza_other` |  |  |
| * The bar is cut into {{d}} equal pieces. {{count}} is coloured, so it is {{fraction}}. | La barre est coupée en {{d}} parts égales. {{count}} est coloriée, donc c’est {{fraction}}. | `app.fraction-bakery:why.cut.bar_one` |  |  |
| * The bar is cut into {{d}} equal pieces. {{count}} are coloured, so it is {{fraction}}. | La barre est coupée en {{d}} parts égales. {{count}} sont coloriées, donc c’est {{fraction}}. | `app.fraction-bakery:why.cut.bar_other` |  |  |
| The bottom number tells how many slices, the top number how many are coloured. | Le nombre du bas dit en combien de parts on coupe, le nombre du haut combien sont coloriées. | `app.fraction-bakery:why.numbers.pizza` |  |  |
| * The bottom number tells how many pieces, the top number how many are coloured. | Le nombre du bas dit en combien de parts on coupe, le nombre du haut combien sont coloriées. | `app.fraction-bakery:why.numbers.bar` |  |  |
| You swapped the top and the bottom. | Tu as inversé le haut et le bas. | `app.fraction-bakery:why.swapped` |  |  |
| * Double it: {{n}} + {{n}} = {{twice}}. That is more than {{d}}, so it is more than half. | Double-le : {{n}} + {{n}} = {{twice}}. C’est plus que {{d}}, donc c’est plus de la moitié. | `app.fraction-bakery:why.half.more` |  |  |
| * Double it: {{n}} + {{n}} = {{twice}}. That is less than {{d}}, so it is less than half. | Double-le : {{n}} + {{n}} = {{twice}}. C’est moins que {{d}}, donc c’est moins de la moitié. | `app.fraction-bakery:why.half.less` |  |  |
| * Double it: {{n}} + {{n}} = {{twice}}. That is exactly {{d}}, so it is exactly half. | Double-le : {{n}} + {{n}} = {{twice}}. C’est exactement {{d}}, donc c’est exactement la moitié. | `app.fraction-bakery:why.half.exactly` |  |  |
| The slices are the same size, so more slices is more. | Les parts ont la même taille, donc plus de parts, c’est plus. | `app.fraction-bakery:why.rule.sameD` |  |  |
| More slices means smaller slices. | Plus on coupe de parts, plus elles sont petites. | `app.fraction-bakery:why.rule.sameN` |  |  |
| * {{big}} is bigger than {{small}}, but the pieces are smaller. | {{big}} est plus grand que {{small}}, mais les parts sont plus petites. | `app.fraction-bakery:why.rule.unit` |  |  |
| * Both are exactly half, so they are the same. | Les deux sont exactement la moitié, donc elles sont égales. | `app.fraction-bakery:why.rule.halves` |  |  |
| * Got it | J’ai compris | `app.fraction-bakery:why.gotIt` |  |  |

### Tell the time: Match the clock (ENH-0011, sprint 06)

A second way to play Tell the time: the child sees a digital time such as 15:45 and picks the matching
clock out of 4. For 24-hour times the game adds the part of the day after the time in words, e.g.
"quatre heures moins le quart de l’après-midi". Checker questions: (1) Is "Horloge" right for a clock
with hands here, or "Pendule"? (2) Are "du matin" (00-11), "de l’après-midi" (12-17) and "du soir"
(18-23) natural? Would you say "de la nuit" for 00-04? Norwegian, for reference: "Les klokka",
"Finn riktig klokke", "15 er 3 om ettermiddagen (15 - 12 = 3)".

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| How do you want to play? | Comment veux-tu jouer ? | `app.tell-time:mode.title` |  |  |
| Read the clock | Lire l’horloge | `app.tell-time:mode.readClock` |  |  |
| Match the clock | Trouver la bonne horloge | `app.tell-time:mode.matchClock` |  |  |
| Which clock shows this time? | Quelle horloge montre cette heure ? | `app.tell-time:match.question` |  |  |
| Choose the clock | Choisis l’horloge | `app.tell-time:match.options` |  |  |
| Clock {{n}} | Horloge {{n}} | `app.tell-time:match.clockName` |  |  |
| Right answer | Bonne réponse | `app.tell-time:match.rightTag` |  |  |
| Not this one | Pas celle-ci | `app.tell-time:match.wrongTag` |  |  |
| {{digits}} is {{time}}. (e.g. 15:45 is quarter to four in the afternoon.) | {{digits}}, c’est {{time}}. (ex. 15:45, c’est quatre heures moins le quart de l’après-midi.) | `app.tell-time:match.says` |  |  |
| {{h24}} is {{h12}} {{part}} ({{h24}} - 12 = {{h12}}) (e.g. 15 is 3 in the afternoon) | {{h24}} h, c’est {{h12}} h {{part}} ({{h24}} - 12 = {{h12}}) (ex. 15 h, c’est 3 h de l’après-midi) | `app.tell-time:match.hour24` |  |  |
| in the morning / at night (00-11) | du matin | part of day, in code: logic/digital.ts |  |  |
| in the afternoon (12-17) | de l’après-midi | part of day, in code: logic/digital.ts |  |  |
| in the evening (18-23) | du soir | part of day, in code: logic/digital.ts |  |  |
### Daily goal and days in a row (ENH-0020)

A small card on the home page, "Today's goal: 3 rounds", with three round markers, and a notice
in the game on the round that reaches the goal. It never scolds: no countdown, no "you lost your
streak", and "days in a row" only shows from 2 days on. Rows marked * are new wording that was not
in the item's table: please check them first. "Round" is "manche", the same word
the games use ("Quitter cette manche ?", Otto's "Quelle manche !"). "0 manche" / "1 manche" are
singular (French counts 0 and 1 as singular).

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| Today's goal: {{goal}} rounds | Objectif du jour : {{goal}} manches | `home:dailyGoal.title` |  |  |
| * {{count}} of {{goal}} rounds today (0 or 1) | {{count}} manche sur {{goal}} aujourd’hui | `home:dailyGoal.progress_one` |  |  |
| {{count}} of {{goal}} rounds today (2 and more) | {{count}} manches sur {{goal}} aujourd’hui | `home:dailyGoal.progress_other` |  |  |
| Today's goal reached! Well done! | Objectif du jour atteint ! Bravo ! | `home:dailyGoal.met` |  |  |
| * Today's goal reached! (the notice in the game) | Objectif du jour atteint ! | `home:dailyGoal.reached` |  |  |
| {{count}} days in a row | {{count}} jours de suite | `home:dailyGoal.daysInRow` |  |  |

### Fraction bakery levels 4-5: equal fractions, simplest form (ENH-0048)

Level 4 asks "2/4 = ?/8", "3/? = 9/12" and "which picture shows the same amount"; level 5 asks for
the simplest form. A wrong answer draws both pictures (the finer one cut by thin lines) and an
equation line such as `6/8 = (6 : 2)/(8 : 2) = 3/4`. Rows marked * were not in the item's table.
Note: the item's "parts colorées" became "parts coloriées" (tech-lead review), as everywhere else in the game.

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| Fill in the missing number. | Trouve le nombre qui manque. | `app.fraction-bakery:question.missing` |  |  |
| Which picture shows the same amount? | Quelle image montre la même quantité ? | `app.fraction-bakery:question.same` |  |  |
| Write it in its simplest form. | Écris-la sous sa forme la plus simple. | `app.fraction-bakery:question.simplify` |  |  |
| Cut every piece into {{k}}: there are {{k}} times as many pieces, and {{k}} times as many coloured ones. The amount stays the same. | Coupe chaque part en {{k}} : il y a {{k}} fois plus de parts, et {{k}} fois plus de parts coloriées. La quantité ne change pas. | `app.fraction-bakery:why.cutEvery` |  |  |
| Divide the top and the bottom by {{g}}. | Divise le nombre du haut et celui du bas par {{g}}. | `app.fraction-bakery:why.divide` |  |  |
| You can still divide by {{g}}. | Tu peux encore diviser par {{g}}. | `app.fraction-bakery:why.still` |  |  |
| equal fractions | les fractions égales | `app.fraction-bakery:levelName.4` |  |  |
| the simplest form | la forme la plus simple | `app.fraction-bakery:levelName.5` |  |  |
| * The same amount, cut two ways | La même quantité, coupée de deux façons | `app.fraction-bakery:why.pictures` |  |  |
| * {{a}} is the same as {{b}} (spoken name of the equation line) | {{a}}, c’est la même quantité que {{b}} | `app.fraction-bakery:say.equation` |  |  |
| * × / ÷ (signs in the equation line) | × / : | `app.fraction-bakery:sign.times / sign.divide` |  |  |

### "Tell us" bug and idea reports (ENH-0057)

A "Tell us" button at the bottom of every signed-in page opens a small dialog: pick "Something is
wrong" or "I have an idea", write a few words, Send. The parent reads them on the admin page
(admin rows use "vous", like the rest of the admin page). Rows marked * were not in the item's table.

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| Tell us (button and dialog title) | Dis-nous | `report:button`, `report:title` |  |  |
| Something is wrong | Quelque chose ne marche pas | `report:kind.bug` |  |  |
| I have an idea | J’ai une idée | `report:kind.idea` |  |  |
| What happened? What is your idea? | Qu’est-ce qui s’est passé ? Quelle est ton idée ? | `report:message` |  |  |
| * {{count}} character left (0 or 1) | Encore {{count}} caractère | `report:left_one` |  |  |
| {{count}} characters left | Encore {{count}} caractères | `report:left_other` |  |  |
| We also send: page, language, app version, screen size. | On envoie aussi : la page, la langue, la version, la taille de l’écran. | `report:context` |  |  |
| Send / Cancel | Envoyer / Annuler | `report:send`, `report:cancel` |  |  |
| * Close (after sending) | Fermer | `report:close` |  |  |
| Pick one and write a few words. | Choisis une réponse et écris quelques mots. | `report:hint` |  |  |
| Thanks! A grown-up will read it. | Merci ! Un adulte va le lire. | `report:thanks` |  |  |
| You have sent a lot of reports. Try again later. | Tu as envoyé beaucoup de messages. Réessaie plus tard. | `report:rateLimited` |  |  |
| The report box is full. Ask a grown-up to read the reports. | La boîte à messages est pleine. Demande à un adulte de lire les messages. | `report:full` |  |  |
| Reports ({{count}}) | Messages ({{count}}) | `admin:reports.title` |  |  |
| * Bugs and ideas the kids sent with "Tell us". Copy them to the team, then press Done. | Les problèmes et les idées envoyés par les enfants avec « Dis-nous ». Copiez-les pour l’équipe, puis appuyez sur Traité. | `admin:reports.intro` |  |  |
| * Loading reports... | Chargement des messages... | `admin:reports.loading` |  |  |
| No reports right now. | Aucun message pour l’instant. | `admin:reports.empty` |  |  |
| * Where / Language / Version / Screen / Text size / When | Où / Langue / Version / Écran / Taille du texte / Quand | `admin:reports.where` ... `admin:reports.when` |  |  |
| Done | Traité | `admin:reports.done` |  |  |
| * Done: remove the report from {{name}} (screen reader name) | Traité : retirer le message de {{name}} | `admin:reports.doneLabel` |  |  |
| Copy all / Copied | Tout copier / Copié | `admin:reports.copyAll`, `admin:reports.copied` |  |  |
| * Could not copy. Try again. | Impossible de copier. Réessayez. | `admin:reports.copyFailed` |  |  |

### Fraction bakery levels 6-7: percent and decimals (ENH-0049)

Level 6 asks "3/4 = ? %" and "75 % = ?"; level 7 mixes in decimals ("0,75") and hundredths (7/100).
A wrong answer colours a 10 x 10 chocolate bar and shows `3/4 = 75/100 = 75 % = 0,75`. Numbers like
"75 %" and "0,75" are written by the browser's French number format. Rows marked * were not in the item's table.

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| What percent is it? | Ça fait combien de pour cent ? | `app.fraction-bakery:question.toPercent` |  |  |
| Which fraction is it? | C’est quelle fraction ? | `app.fraction-bakery:question.whichFraction` |  |  |
| Write it as a decimal. | Écris-le sous forme de nombre décimal. | `app.fraction-bakery:question.toDecimal` |  |  |
| Percent means “out of 100”. | « Pour cent » veut dire « sur 100 ». | `app.fraction-bakery:why.percentMeans` |  |  |
| {{dec}} is {{h}} hundredths. | {{dec}}, c’est {{h}} centièmes. | `app.fraction-bakery:why.decimalIs_other` |  |  |
| percent | les pourcentages | `app.fraction-bakery:levelName.6` |  |  |
| decimals and percent | les nombres décimaux et les pourcentages | `app.fraction-bakery:levelName.7` |  |  |
| * {{dec}} is {{h}} hundredth. | {{dec}}, c’est {{h}} centième. | `app.fraction-bakery:why.decimalIs_one` |  |  |
| * Colour {{fraction}} of the chocolate bar: that is {{h}} squares of 100, so {{h}} hundredths. | Colorie {{fraction}} de la tablette de chocolat : ça fait {{h}} carrés sur 100, donc {{h}} centièmes. | `app.fraction-bakery:why.hundred_other` |  |  |
| * Colour {{fraction}} of the chocolate bar: that is {{h}} square of 100, so {{h}} hundredth. | Colorie {{fraction}} de la tablette de chocolat : ça fait {{h}} carré sur 100, donc {{h}} centième. | `app.fraction-bakery:why.hundred_one` |  |  |
| * Not {{wrong}} hundredths: that is {{wrongDec}}. | Pas {{wrong}} centièmes : ça, c’est {{wrongDec}}. | `app.fraction-bakery:why.slip_other` |  |  |
| * Not {{wrong}} hundredth: that is {{wrongDec}}. | Pas {{wrong}} centième : ça, c’est {{wrongDec}}. | `app.fraction-bakery:why.slip_one` |  |  |
| * {{count}} of 100 equal squares are coloured. | {{count}} carrés égaux sur 100 sont coloriés. | `app.fraction-bakery:say.hundred_other` |  |  |
| * {{count}} of 100 equal squares is coloured. | {{count}} carré égal sur 100 est colorié. | `app.fraction-bakery:say.hundred_one` |  |  |
| * {{a}} is {{pct}} and {{dec}}. | {{a}}, c’est {{pct}} et {{dec}}. | `app.fraction-bakery:say.chain` |  |  |

### Measuring lab (ENH-0058)

A new game: convert and compare length, mass, volume and time units. A wrong answer draws the unit
staircase (or the time ladder h -> min -> s) with the "from" and "to" steps tagged, a worked line
and, when the pick is a typical slip, a sentence naming it. Rows marked * were not in the item's
table. Deviations: level 4 is "la comparaison des mesures" (the item's "comparer" does not fit
"Entraînons-nous encore un peu sur {{what}}"); the unit symbols (mm ... l, h, min, s) are in
`unit.*`, so "l" can become "L". Result, goal and button lines are the same as Fraction bakery's.
Checker questions: (1) Do French schools write "l" or "L" for litre? (2) Is "tableau de
conversion" the term kids know for the staircase (`why.stairs`)? (3) "départ" / "arrivée" as the
tags on the lit steps?

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| Measuring lab | Le labo des mesures | `app.measure-lab:title` |  |  |
| Convert and compare metres, grams, litres and minutes. | Convertis et compare des mètres, des grammes, des litres et des minutes. | `app.measure-lab:description` |  |  |
| How much is {{amount}} in {{unit}}? | Combien font {{amount}} en {{unit}} ? | `app.measure-lab:question.convert` |  |  |
| Which is more? | Lequel est le plus grand ? | `app.measure-lab:question.compare` |  |  |
| They are the same. | C’est pareil. | `app.measure-lab:answer.same` |  |  |
| * millimetre | millimètre | `app.measure-lab:unitName.mm.one` |  |  |
| * millimetres | millimètres | `app.measure-lab:unitName.mm.other` |  |  |
| * centimetre | centimètre | `app.measure-lab:unitName.cm.one` |  |  |
| * centimetres | centimètres | `app.measure-lab:unitName.cm.other` |  |  |
| * decimetre | décimètre | `app.measure-lab:unitName.dm.one` |  |  |
| * decimetres | décimètres | `app.measure-lab:unitName.dm.other` |  |  |
| * metre | mètre | `app.measure-lab:unitName.m.one` |  |  |
| * metres | mètres | `app.measure-lab:unitName.m.other` |  |  |
| * kilometre | kilomètre | `app.measure-lab:unitName.km.one` |  |  |
| * kilometres | kilomètres | `app.measure-lab:unitName.km.other` |  |  |
| * gram | gramme | `app.measure-lab:unitName.g.one` |  |  |
| * grams | grammes | `app.measure-lab:unitName.g.other` |  |  |
| * kilogram | kilogramme | `app.measure-lab:unitName.kg.one` |  |  |
| * kilograms | kilogrammes | `app.measure-lab:unitName.kg.other` |  |  |
| * millilitre | millilitre | `app.measure-lab:unitName.ml.one` |  |  |
| * millilitres | millilitres | `app.measure-lab:unitName.ml.other` |  |  |
| * centilitre | centilitre | `app.measure-lab:unitName.cl.one` |  |  |
| * centilitres | centilitres | `app.measure-lab:unitName.cl.other` |  |  |
| * decilitre | décilitre | `app.measure-lab:unitName.dl.one` |  |  |
| * decilitres | décilitres | `app.measure-lab:unitName.dl.other` |  |  |
| * litre | litre | `app.measure-lab:unitName.l.one` |  |  |
| * litres | litres | `app.measure-lab:unitName.l.other` |  |  |
| * second | seconde | `app.measure-lab:unitName.s.one` |  |  |
| * seconds | secondes | `app.measure-lab:unitName.s.other` |  |  |
| * minute | minute | `app.measure-lab:unitName.min.one` |  |  |
| * minutes | minutes | `app.measure-lab:unitName.min.other` |  |  |
| * hour | heure | `app.measure-lab:unitName.h.one` |  |  |
| * hours | heures | `app.measure-lab:unitName.h.other` |  |  |
| * hours and minutes | heures et minutes | `app.measure-lab:unitName.hmin.one` |  |  |
| * hours and minutes | heures et minutes | `app.measure-lab:unitName.hmin.other` |  |  |
| * minutes and seconds | minutes et secondes | `app.measure-lab:unitName.mins.one` |  |  |
| * minutes and seconds | minutes et secondes | `app.measure-lab:unitName.mins.other` |  |  |
| * × | × | `app.measure-lab:sign.times` |  |  |
| * ÷ | : | `app.measure-lab:sign.divide` |  |  |
| * {{amount}} is more. | {{amount}}, c’est plus. | `app.measure-lab:feedback.more` |  |  |
| Let's walk down the staircase together! | Descendons l’escalier ensemble ! | `app.measure-lab:otto.look` |  |  |
| * Let's climb the time ladder together! | Grimpons ensemble sur l’échelle du temps ! | `app.measure-lab:otto.lookTime` |  |  |
| length | les longueurs | `app.measure-lab:levelName.1` |  |  |
| mass and volume | les masses et les volumes | `app.measure-lab:levelName.2` |  |  |
| decimals | les nombres décimaux | `app.measure-lab:levelName.3` |  |  |
| comparing amounts | la comparaison des mesures | `app.measure-lab:levelName.4` |  |  |
| time | les durées | `app.measure-lab:levelName.5` |  |  |
| * Let's look at the units | Regardons les unités | `app.measure-lab:why.title` |  |  |
| * The unit staircase: every step down is × 10 | L’escalier des unités : chaque marche vers le bas, c’est × 10 | `app.measure-lab:why.stairs` |  |  |
| * The time ladder: every step down is × 60 | L’échelle du temps : chaque marche vers le bas, c’est × 60 | `app.measure-lab:why.ladder` |  |  |
| * from | départ | `app.measure-lab:why.from` |  |  |
| * to | arrivée | `app.measure-lab:why.to` |  |  |
| One step down the staircase is × 10. | Une marche vers le bas, c’est × 10. | `app.measure-lab:why.rule` |  |  |
| * From {{from}} to {{to}} is {{steps}} step down, so multiply by {{factor}}. | De {{from}} à {{to}}, on descend de {{steps}} marche, donc on multiplie par {{factor}}. | `app.measure-lab:why.down.one` |  |  |
| From {{from}} to {{to}} is {{steps}} steps down, so multiply by {{factor}}. | De {{from}} à {{to}}, on descend de {{steps}} marches, donc on multiplie par {{factor}}. | `app.measure-lab:why.down.other` |  |  |
| * From {{from}} to {{to}} is {{steps}} step up, so divide by {{factor}}. | De {{from}} à {{to}}, on monte de {{steps}} marche, donc on divise par {{factor}}. | `app.measure-lab:why.up.one` |  |  |
| From {{from}} to {{to}} is {{steps}} steps up, so divide by {{factor}}. | De {{from}} à {{to}}, on monte de {{steps}} marches, donc on divise par {{factor}}. | `app.measure-lab:why.up.other` |  |  |
| * {{a}} = {{b}}. | {{a}} = {{b}}. | `app.measure-lab:why.equals` |  |  |
| * {{more}} is more than {{less}}. | {{more}}, c’est plus que {{less}}. | `app.measure-lab:why.compare.more` |  |  |
| * {{a}} and {{b}} are the same amount. | {{a}} et {{b}}, c’est pareil. | `app.measure-lab:why.compare.same` |  |  |
| * One hour is 60 minutes, and one minute is 60 seconds. | Une heure, c’est 60 minutes, et une minute, c’est 60 secondes. | `app.measure-lab:why.time.rule` |  |  |
| * {{a}} = {{n}} × 60 {{unit}} = {{b}}. | {{a}} = {{n}} × 60 {{unit}} = {{b}}. | `app.measure-lab:why.time.times` |  |  |
| * {{n}} ÷ 60 = {{m}}, so {{a}} = {{b}}. | {{n}} : 60 = {{m}}, donc {{a}} = {{b}}. | `app.measure-lab:why.time.divide` |  |  |
| * {{whole}} = {{wholeIn}}, and {{n}} + {{m}} = {{b}}. | {{whole}} = {{wholeIn}}, et {{n}} + {{m}} = {{b}}. | `app.measure-lab:why.time.fromMixed` |  |  |
| * {{a}} = {{whole}} + {{rest}} = {{b}}. | {{a}} = {{whole}} + {{rest}} = {{b}}. | `app.measure-lab:why.time.toMixed` |  |  |
| * {{part}} = {{partIn}}, so {{a}} = {{b}}. | {{part}} = {{partIn}}, donc {{a}} = {{b}}. | `app.measure-lab:why.time.decimalHours` |  |  |
| You multiplied by {{used}}, but it is {{factor}}. | Tu as multiplié par {{used}}, mais c’est {{factor}}. | `app.measure-lab:why.slip.factorTimes` |  |  |
| * You divided by {{used}}, but it is {{factor}}. | Tu as divisé par {{used}}, mais c’est {{factor}}. | `app.measure-lab:why.slip.factorDivide` |  |  |
| A smaller unit needs a bigger number. You went the wrong way. | Une unité plus petite donne un plus grand nombre. Tu as pris le mauvais sens. | `app.measure-lab:why.slip.directionDown` |  |  |
| * A bigger unit needs a smaller number. You went the wrong way. | Une unité plus grande donne un plus petit nombre. Tu as pris le mauvais sens. | `app.measure-lab:why.slip.directionUp` |  |  |
| * Watch the decimal point: {{a}} is {{right}}, not {{wrong}}. | Attention à la virgule : {{a}}, c’est {{right}}, pas {{wrong}}. | `app.measure-lab:why.slip.comma` |  |  |
| One hour is 60 minutes, not 100. | Une heure, c’est 60 minutes, pas 100. | `app.measure-lab:why.slip.hour100` |  |  |
| * One minute is 60 seconds, not 100. | Une minute, c’est 60 secondes, pas 100. | `app.measure-lab:why.slip.minute100` |  |  |

### Admin: "give this to your child" card, headings without a number (ENH-0023, BUG-0048)

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| Tell your child the PIN you chose. We can't show it again. | Donnez à votre enfant le code PIN que vous avez choisi. Nous ne pourrons plus l’afficher. | `admin:card.created` |  |  |
| Pass on the PIN you chose. We can't show it again. (for a new grown-up) | Transmettez le code PIN que vous avez choisi. Nous ne pourrons plus l’afficher. | `admin:card.createdAdmin` |  |  |
| Tell {{name}} they can sign in now with the PIN they chose. | Dites à {{name}} qu’il ou elle peut se connecter maintenant avec le code PIN choisi. | `admin:card.approved` |  |  |
| Close | Fermer | `admin:card.close` |  |  |
| Requests | Demandes | `admin:requests.heading` |  |  |
| Reports | Messages | `admin:reports.heading` |  |  |

Removed with ENH-0023: `admin:form.created` and `admin:requests.approved`.

### Robot route (ENH-0062)

New game: plan a list of steps that brings a robot to a flag. Buttons, result and level lines shared with
Measuring lab are not repeated here. `*` = only seen in some situations.
Checker questions: (1) Is "énigme" right for one puzzle of five? (2) Does a child understand "motif" as the
pattern in a list of steps? (3) Is "au passage 3 de la liste" clear for "the 3rd time through the list"?

| English | French | Where (key) | OK? | Better wording |
|---|---|---|---|---|
| Robot route | Le chemin du robot | `app.robot-route:title` |  |  |
| Plan the steps that bring the robot to the flag. | Prépare les étapes qui mènent le robot au drapeau. | `app.robot-route:description` |  |  |
| Puzzle {{n}} of {{total}} | Énigme {{n}} sur {{total}} | `app.robot-route:progress` |  |  |
| Try {{n}} of {{max}} | Essai {{n}} sur {{max}} | `app.robot-route:try` |  |  |
| Make a list of steps that brings the robot to the flag. Then press Go! | Fais une liste d’étapes qui mène le robot au drapeau. Puis appuie sur « C’est parti ! » | `app.robot-route:prompt.plain` |  |  |
| The list is short, but the robot can do it many times. Find the pattern that leads to the flag! | La liste est courte, mais le robot peut la faire plusieurs fois. Trouve le motif qui mène au drapeau ! | `app.robot-route:prompt.repeat` |  |  |
| A grid with {{size}} rows and {{size}} columns. | Une grille de {{size}} lignes et {{size}} colonnes. | `app.robot-route:grid.size` |  |  |
| The robot is in {{cell}} and faces {{dir}}. | Le robot est à la {{cell}} et regarde vers {{dir}}. | `app.robot-route:grid.robot` |  |  |
| The flag is in {{cell}}. | Le drapeau est à la {{cell}}. | `app.robot-route:grid.flag` |  |  |
| Rocks: {{cells}}. | Rochers : {{cells}}. | `app.robot-route:grid.rocks` |  |  |
| There are no rocks. | Il n’y a pas de rochers. | `app.robot-route:grid.noRocks` |  |  |
| row {{row}}, column {{col}} | ligne {{row}}, colonne {{col}} | `app.robot-route:grid.cell` |  |  |
| up | le haut | `app.robot-route:grid.dir.0` |  |  |
| right | la droite | `app.robot-route:grid.dir.1` |  |  |
| down | le bas | `app.robot-route:grid.dir.2` |  |  |
| left | la gauche | `app.robot-route:grid.dir.3` |  |  |
| Forward | Avance | `app.robot-route:step.F` |  |  |
| Turn left | Tourne à gauche | `app.robot-route:step.L` |  |  |
| Turn right | Tourne à droite | `app.robot-route:step.R` |  |  |
| Step {{n}}: {{name}} | Étape {{n}} : {{name}} | `app.robot-route:step.named` |  |  |
| Add a step | Ajouter une étape | `app.robot-route:pad` |  |  |
| Your list | Ta liste | `app.robot-route:list.title` |  |  |
| {{n}} of {{max}} steps | Étapes : {{n}} sur {{max}} | `app.robot-route:list.count` |  |  |
| Your list is empty. Add the first step! | Ta liste est vide. Ajoute la première étape ! | `app.robot-route:list.empty` |  |  |
| Tap a step to change the list there. | Touche une étape pour changer la liste à cet endroit. | `app.robot-route:list.tap` |  |  |
| * New steps go in after step {{n}}. | Les nouvelles étapes vont après l’étape {{n}}. | `app.robot-route:list.after` |  |  |
| * New steps go in first. | Les nouvelles étapes vont au début. | `app.robot-route:list.first` |  |  |
| * The list is full. | La liste est pleine. | `app.robot-route:list.full` |  |  |
| Remove step {{n}} | Enlever l’étape {{n}} | `app.robot-route:list.remove` |  |  |
| Remove last step | Enlever la dernière étape | `app.robot-route:list.removeLast` |  |  |
| Clear the list | Vider la liste | `app.robot-route:list.clear` |  |  |
| Do the list {{n}} time | Fais la liste {{n}} fois | `app.robot-route:repeat.one` |  |  |
| Do the list {{n}} times | Fais la liste {{n}} fois | `app.robot-route:repeat.other` |  |  |
| Go! | C’est parti ! | `app.robot-route:go` |  |  |
| Skip to the end | Aller à la fin | `app.robot-route:skip` |  |  |
| Time {{n}} of {{total}} | Passage {{n}} sur {{total}} | `app.robot-route:lap` |  |  |
| * The robot reached the flag! | Le robot est arrivé au drapeau ! | `app.robot-route:outcome.goal` |  |  |
| * The robot bumped into a rock at step {{step}}. | Le robot a heurté un rocher à l’étape {{step}}. | `app.robot-route:outcome.rock` |  |  |
| * The robot bumped into the edge at step {{step}}. | Le robot a heurté le bord à l’étape {{step}}. | `app.robot-route:outcome.edge` |  |  |
| * The robot bumped into a rock at step {{step}}, time {{lap}} through the list. | Le robot a heurté un rocher à l’étape {{step}}, au passage {{lap}} de la liste. | `app.robot-route:outcome.rockLap` |  |  |
| * The robot bumped into the edge at step {{step}}, time {{lap}} through the list. | Le robot a heurté le bord à l’étape {{step}}, au passage {{lap}} de la liste. | `app.robot-route:outcome.edgeLap` |  |  |
| * The list ended before the robot reached the flag. | La liste s’est terminée avant le drapeau. | `app.robot-route:outcome.end` |  |  |
| * +{{n}} route point | +{{n}} point de route | `app.robot-route:points.one` |  |  |
| +{{n}} route points | +{{n}} points de route | `app.robot-route:points.other` |  |  |
| * Good try! How can the robot get around the rock? | Bel essai ! Comment le robot peut-il contourner le rocher ? | `app.robot-route:otto.rock` |  |  |
| * Good try! Where should the robot turn? | Bel essai ! Où le robot doit-il tourner ? | `app.robot-route:otto.edge` |  |  |
| * You are on the way! What should the robot do next? | Tu es sur la bonne voie ! Que doit faire le robot ensuite ? | `app.robot-route:otto.end` |  |  |
| * That was a tricky one! Let's look at one way together. | Pas facile, celle-là ! Regardons ensemble un chemin. | `app.robot-route:otto.way` |  |  |
| * One way that works | Un chemin qui marche | `app.robot-route:way.title` |  |  |
| * Follow the numbers from the robot to the flag. | Suis les numéros du robot jusqu’au drapeau. | `app.robot-route:way.plain` |  |  |
| * short routes | les chemins courts | `app.robot-route:levelName.1` |  |  |
| * going around rocks | le contournement des rochers | `app.robot-route:levelName.2` |  |  |
| * long routes | les longs chemins | `app.robot-route:levelName.3` |  |  |
| * repeating a list | la répétition d’une liste | `app.robot-route:levelName.4` |  |  |
| * long lists that repeat | les longues listes à répéter | `app.robot-route:levelName.5` |  |  |
| You solved {{solved}} of {{total}} | Énigmes résolues : {{solved}} sur {{total}} | `app.robot-route:result.title` |  |  |
| {{points}} of {{max}} route points | Points de route : {{points}} sur {{max}} | `app.robot-route:result.points` |  |  |
| * One more round with {{good}} of 10 route points to reach level {{level}} | Encore une manche avec {{good}} points de route sur 10 pour atteindre le niveau {{level}} | `app.robot-route:goal.oneMore` |  |  |
| * Get {{good}} of 10 route points two rounds in a row to reach level {{level}} | Obtiens {{good}} points de route sur 10 deux manches d’affilée pour atteindre le niveau {{level}} | `app.robot-route:goal.rounds` |  |  |
