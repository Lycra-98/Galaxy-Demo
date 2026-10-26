-- ============================================================
-- elpis-demo 数据库结构（MySQL 8.0+ / 9.x）
--
-- 由 db/init.js 执行；也可手工 source 这个文件。
-- 表名统一 demo_ 前缀，避免和你库里已有的表冲突。
-- ============================================================

CREATE DATABASE IF NOT EXISTS `elpis_demo`
    DEFAULT CHARACTER SET utf8mb4;

USE `elpis_demo`;

-- ------------------------------------------------------------
-- 人员表
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `demo_user` (
    `id`            INT UNSIGNED    NOT NULL AUTO_INCREMENT,
    `username`      VARCHAR(32)     NOT NULL                COMMENT '登录账号，唯一',
    `name`          VARCHAR(32)     NOT NULL DEFAULT ''     COMMENT '姓名',
    `role`          VARCHAR(16)     NOT NULL DEFAULT '普通用户' COMMENT '角色：管理员 / 普通用户',
    `status`        VARCHAR(8)      NOT NULL DEFAULT '启用'  COMMENT '状态：启用 / 停用',
    `salt`          VARCHAR(32)     NOT NULL                COMMENT 'scrypt salt',
    `password_hash` VARCHAR(128)    NOT NULL                COMMENT 'scrypt 派生结果',
    `last_login_at` DATETIME        NULL                    COMMENT '最近登录时间',
    `created_at`    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at`    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_username` (`username`),
    KEY `idx_role` (`role`),
    KEY `idx_status` (`status`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '人员';

-- ------------------------------------------------------------
-- 商品表
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `demo_product` (
    `id`         INT UNSIGNED   NOT NULL AUTO_INCREMENT,
    `name`       VARCHAR(64)    NOT NULL              COMMENT '商品名称',
    `price`      DECIMAL(10, 2) NOT NULL DEFAULT 0.00 COMMENT '价格',
    `status`     VARCHAR(8)     NOT NULL DEFAULT '在售' COMMENT '状态：在售 / 下架',
    `created_at` DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    KEY `idx_name` (`name`),
    KEY `idx_status` (`status`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '商品';
