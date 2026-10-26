/**
 * 格式化扩展
 *
 * 框架侧：elpis-core/loader/extend.js 扫 cwd/app/extend/**\/*.js，
 * 执行 module.exports(app)，把返回值挂到 app.<文件名>
 *
 * 所以这里是 app.format.dateTime(...)
 * 注意：extend 在 service 之前加载，所以 service 里可以直接用
 */
module.exports = () => {
    const pad = (n) => String(n).padStart(2, '0');

    return {
        /**
         * Date / 时间字符串 → 'YYYY-MM-DD HH:mm:ss'
         * MySQL 的 DATETIME 经 mysql2 出来是 Date 对象，直接丢给前端会变成 ISO 串
         */
        dateTime(value) {
            if (!value) { return null; }

            const d = value instanceof Date ? value : new Date(value);
            if (Number.isNaN(d.getTime())) { return null; }

            return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} `
                + `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
        }
    };
};
