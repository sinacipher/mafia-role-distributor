# راهنمای انتشار در GitHub و Vercel (ویندوز)

## ۱. آماده‌سازی فایل‌ها

1. فایل ZIP را از حالت فشرده خارج کنید.
2. پوشهٔ `mafia-role-distributor` را در مسیر دلخواه قرار دهید؛ برای نمونه `F:\Desktop\mafia-role-distributor`.
3. داخل پوشه، روی نوار آدرس File Explorer کلیک کنید، `cmd` بنویسید و Enter بزنید.

## ۲. بررسی محلی

در پنجرهٔ CMD این دستورها را به‌ترتیب اجرا کنید:

```bat
node -v
npm install
npm test
npm run typecheck
npm run build
```

نسخهٔ Node باید 22 یا جدیدتر باشد. برای اجرای محلی:

```bat
npm run dev
```

سپس `http://localhost:3000` را باز کنید.

## ۳. ساخت مخزن GitHub

1. در GitHub یک مخزن جدید با نام `mafia-role-distributor` بسازید.
2. مخزن را خالی بسازید؛ README، `.gitignore` یا License خودکار اضافه نکنید.
3. در CMD، از داخل پوشهٔ پروژه دستورهای زیر را اجرا کنید. آدرس مخزن را با آدرس واقعی مخزن خودتان جایگزین کنید.

```bat
git init
git add .
git commit -m "Mobile Mafia role distribution update"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/mafia-role-distributor.git
git push -u origin main
```

اگر پوشه قبلاً به مخزن دیگری متصل شده است، پیش از `git remote add` این دستور را اجرا کنید:

```bat
git remote remove origin
```

سپس `git remote add origin ...` و `git push -u origin main` را اجرا کنید.

## ۴. اتصال به Vercel

1. وارد Vercel شوید و **Add New → Project** را انتخاب کنید.
2. مخزن `mafia-role-distributor` را Import کنید.
3. Framework باید روی **Next.js** تشخیص داده شود.
4. Root Directory را روی ریشهٔ مخزن بگذارید.
5. در Project Settings → General، نسخهٔ Node.js را روی **22.x** قرار دهید.
6. Environment Variables لازم نیست؛ هیچ متغیر محیطی برای این پروژه تعریف نکنید.
7. روی **Deploy** کلیک کنید.

پس از انتشار، با هر بار اجرای `git add .`، `git commit -m "..."` و `git push`، Vercel به‌صورت خودکار نسخهٔ جدید را منتشر می‌کند.
