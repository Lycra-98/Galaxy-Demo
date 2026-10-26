/**
 * 密码派生（scrypt）
 *
 * 放在 app/lib/ 下是刻意的：框架的 7 个 loader 只扫
 * controller / extend / middleware / router / router-schema / service，
 * 不会扫 app/lib，所以这里就是个普通模块，能被 service 和 db/init.js 共用。
 */
const crypto = require('crypto');

const KEY_LENGTH = 32;

/** 派生密码哈希（十六进制字符串，64 字符） */
function hash(password, salt) {
    return crypto.scryptSync(String(password), String(salt), KEY_LENGTH).toString('hex');
}

/** 生成随机 salt（16 字符） */
function makeSalt() {
    return crypto.randomBytes(8).toString('hex');
}

/**
 * 校验密码
 * @returns {boolean}
 */
function verify(password, salt, expectedHash) {
    if (typeof expectedHash !== 'string' || !expectedHash) { return false; }

    const input = hash(password, salt);
    // 长度不等时 timingSafeEqual 会抛错，必须先比长度
    if (input.length !== expectedHash.length) { return false; }

    return crypto.timingSafeEqual(Buffer.from(input), Buffer.from(expectedHash));
}

module.exports = { hash, makeSalt, verify, KEY_LENGTH };
