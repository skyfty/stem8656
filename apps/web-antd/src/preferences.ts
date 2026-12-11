import { defineOverridesPreferences } from '@vben/preferences';

/**
 * @description 项目配置文件
 * 只需要覆盖项目中的一部分配置，不需要的配置不用覆盖，会自动使用默认配置
 * !!! 更改配置后请清空缓存，否则可能不生效
 */
export const overridesPreferences = defineOverridesPreferences({
  app: {
    locale: 'zh-CN',
    name: import.meta.env.VITE_APP_TITLE || '编程教学平台',
  },
  logo: {
    enable: true,
    source: import.meta.env.VITE_APP_LOGO_URL || '/brand-mark.svg',
  },
  theme: {
    colorPrimary: import.meta.env.VITE_APP_PRIMARY_COLOR || '#2563eb',
    mode: 'light',
  },
});
