/**
 * Bot komandalari menyusi (Telegram "/" tugmasi) / Меню команд бота
 */
const config = require('../config/default');
const logger = require('./logger');
const { DEFAULT_LANGUAGE } = require('./i18n');

const COMMANDS = {
  ru: [
    { command: 'start', description: 'Запустить бота' },
    { command: 'menu', description: 'Открыть каталог' },
    { command: 'orders', description: 'Мои заказы' },
    { command: 'lang', description: 'Сменить язык' },
  ],
  uz: [
    { command: 'start', description: 'Botni ishga tushirish' },
    { command: 'menu', description: 'Katalogni ochish' },
    { command: 'orders', description: 'Buyurtmalarim' },
    { command: 'lang', description: "Tilni o'zgartirish" },
  ],
};

const ADMIN_COMMAND = { ru: 'Админ-панель', uz: 'Admin panel' };
const LOGOUT_COMMAND = { ru: 'Выйти из админки', uz: 'Admin paneldan chiqish' };

/** Do'kon egasi / admin menyusida qo'shimcha /admin (boshqa foydalanuvchilarga ko'rinmaydi) */
async function setAdminCommands(telegram, chatId, lang = DEFAULT_LANGUAGE) {
  const key = lang === 'uz' ? 'uz' : 'ru';
  try {
    const extra = [{ command: 'admin', description: ADMIN_COMMAND[key] }];
    // Parol bilan kiriladigan do'konda — chiqish komandasi ham
    if (config.admin.password) extra.push({ command: 'logout', description: LOGOUT_COMMAND[key] });
    await telegram.setMyCommands([...COMMANDS[key], ...extra], {
      scope: { type: 'chat', chat_id: Number(chatId) },
    });
  } catch (error) {
    // Foydalanuvchi botga hali /start yubormagan bo'lsa — keyinroq /start da qayta o'rnatiladi
    logger.warn(`/admin komandasi ${chatId} uchun o'rnatilmadi: ${error.message}`);
  }
}

/** Ishga tushganda: umumiy menyu (brendning standart tilida + ikkinchi til language_code bilan) va adminlar uchun /admin */
async function setupCommands(telegram) {
  const other = DEFAULT_LANGUAGE === 'uz' ? 'ru' : 'uz';
  await telegram.setMyCommands(COMMANDS[DEFAULT_LANGUAGE]);
  await telegram.setMyCommands(COMMANDS[other], { language_code: other });
  for (const id of config.admin.ids) await setAdminCommands(telegram, id);
}

module.exports = { COMMANDS, setupCommands, setAdminCommands };
