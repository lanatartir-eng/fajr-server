سيرفر "الفجر يصنع أهله" (API فقط)

  npm install
  ADMIN_PIN=رمزك ALLOWED_ORIGIN=https://USERNAME.github.io TZ_NAME=Asia/Amman node server.js

المتغيرات:
  ADMIN_PIN        رمز المشرفة (الافتراضي 1234) - غيّريه
  ALLOWED_ORIGIN   عنوان موقع GitHub Pages بدون مسار، مثال https://username.github.io
  TZ_NAME          المنطقة الزمنية للإشعار (الافتراضي Asia/Amman)
  DATA_DIR         مجلد حفظ البيانات (لازم قرص دائم)
  PORT             المنفذ (الافتراضي 3000)

لازم السيرفر يكون على HTTPS وخطته ما بتنام، وعلى قرص دائم.
