# PETA KASGO F&B 1.26.6

**Hasil bedah source hasil decompile APK `id.kasgo.fnb` v1.26.6 (versionCode 12606).**
Dokumen ini memetakan seluruh modul, alur kerja, model data, dan mekanisme internal aplikasi Kasgo F&B - POS restoran/kafe berbasis Android.

> **Cara membaca:** setiap klaim ditandai sumbernya.
> `[KODE]` = terbaca langsung dari source hasil decompile (string, DDL, interface API, konstanta).
> `[INFERENSI]` = kesimpulan dari rangkaian bukti, tapi bagian dalam method-nya tidak terbaca utuh karena obfuscation R8.
> Kalau ragu, anggap `[INFERENSI]`.

---

## 0. Kartu identitas aplikasi

| Item | Nilai | Sumber |
|---|---|---|
| Package | `id.kasgo.fnb` | AndroidManifest |
| Nama | Kasgo F&B | `strings.xml` |
| Versi | 1.26.6 (versionCode 12606) | `apktool.yml` |
| Ukuran APK | 38 MB (39.421.536 byte) | file APK |
| minSdk / target | 26 (Android 8.0) / 36 | `apktool.yml` |
| Jumlah dex | 4 (`classes.dex` … `classes4.dex`) | isi APK |
| Kelas total | ±10.328 kelas (10.328 task decompile) | log jadx |
| Baris Java hasil decompile | ±2,23 juta baris (15.915 file) | hitung file jadx |
| Entity Room | 71 kelas entity | `data/entity/` |
| Tabel database | 76 tabel (termasuk 8 tabel internal Room/WorkManager + 6 tabel sync) | DDL Room |
| Versi database | 119 (migrasi berurutan 13 → 119) | `KasgoDatabase` |
| Route navigasi | ±140 halaman + 36 halaman laporan | `KasgoNavigationKt` |
| Backend lisensi | `https://api.kasgo.id/` | `RetrofitClient` |
| Backend sync | `https://sync.kasgo.id` | `CloudSyncManager` |
| Distribusi update | `https://kasgo.id/dl/fnb-release` | `AppUpdater`, `MigrationAssistant` |
| Support | WhatsApp `+62 815-9848-885`, `support@kasgo.id` | source |

Aplikasi ini bagian dari **suite Kasgo**: manifest mendeklarasikan query ke `id.kasgo.pos`, `id.kasgo.care`, `id.kasgo.laundry`, `id.kasgo.bengkel`, `id.kasgo.cell`, `id.kasgo.rent` - dipakai fitur deteksi/ migrasi antar aplikasi Kasgo. `[KODE]`

---

## 1. Tech stack dan arsitektur

### 1.1 Stack

| Lapisan | Teknologi | Bukti |
|---|---|---|
| UI | Kotlin + Jetpack Compose (Material 3) | 29 layar Compose, `[KODE]` |
| Arsitektur | MVVM: Screen → ViewModel → Repository → DAO → Room | struktur paket |
| Database | Room/SQLite lokal, single source of truth | `KasgoDatabase`, 71 entity |
| Jaringan | Retrofit + OkHttp + Gson (timeout 30s lisensi, 20/60s sync) | `RetrofitClient`, `CloudSyncClient` |
| Background | WorkManager (`CloudSyncWorker`, periodic 15 menit) | `bja.java` (nama work `cloud_sync_periodic`) |
| Push/analytics | Firebase Crashlytics (analytics dimatikan), Firebase Messaging | manifest meta-data |
| Billing | Google Play Billing (redeem license/subscription) | `PlayRedeemRequest`, `PlaySubsidy` |
| Printer | ESC/POS via Bluetooth SPP + TSPL untuk label | `util/printer/` |
| Excel/CSV | Apache POI + parser CSV sendiri | `ExcelExporter`, `ExcelImportHelper`, `CSVHelper` |
| Barcode | CameraX + ML Kit barcode scanning | `libbarhopper_v3.so`, `BarcodeScannerActivity` |
| Crop foto | uCrop (custom activity) | `CustomUCropActivity` |
| Notifikasi | WorkManager + notification channel (`Pengingat Pesanan`) | `CustomerOrderReminderHelper` |

### 1.2 Pola arsitektur

`[INFERENSI, struktur konsisten di seluruh paket]`

```
Compose Screen  ──state──►  ViewModel (StateFlow)  ──►  Repository  ──►  DAO (Room)
      ▲                                                        │
      └──────────────── observe Flow ◄──────────────────────────┘

Aksi tulis:
UI → ViewModel → Repository → Room (INSERT/UPDATE/DELETE)
                              └─ trigger sync_outbox (tabel sync)
                              └─ stock_history ledger (stok produk/bahan)
                              └─ dokumen (nomor TRX/PO/CUST/...) di SharedPreferences
```

Prinsip yang terbaca jelas:

1. **Offline-first.** Semua transaksi ditulis ke SQLite lokal dulu; tidak ada panggilan API saat jualan. Server hanya dipakai untuk lisensi, sync, update, dan pengumuman.
2. **Single source of truth.** Laporan dan dashboard membaca Room (`Flow`), bukan cache memori.
3. **Event ledger untuk stok.** Nilai `products.stock`/`ingredients.stock` direkonsiliasi dari `stock_history` (`UPDATE products SET stock = (SELECT SUM(quantityAdded) ...)`) - bukan satu-satunya tempat menyimpan stok, tapi hasil akhirnya dihitung ulang dari riwayat. `[KODE]`
4. **ID anti-bentrok antar HP.** Saat pairing cloud, tiap perangkat dapat `deviceNo`; `sqlite_sequence` tiap tabel digeser ke `deviceNo × 1.000.000.000.000`, jadi ID dari HP berbeda tidak akan tabrakan. `[KODE]`
5. **Semua perubahan bisa disinkronkan.** Tabel `sync_outbox` diisi trigger untuk setiap INSERT/UPDATE/DELETE; sync mengirim outbox per-baris (payload JSON), bukan dump DB.

### 1.3 Struktur paket source

```
id.kasgo.fnb
├── KasgoApplication          # startup, Crashlytics, inisialisasi DB
├── MainActivity              # Compose host + NavHost + scanner input + intent restore
├── data
│   ├── api                   # Retrofit: lisensi, langganan, versi, pengumuman
│   ├── dao                   # 70+ DAO + 73 model baris/relasi
│   ├── database              # Room database + 100+ migrasi
│   ├── entity                # 71 entity (produk, transaksi, shift, hutang, ...)
│   ├── model                 # model UI (CartItem, OrderType, SelectedModifier)
│   └── repository            # orkestrasi bisnis per domain
├── sync
│   ├── cloud                 # multi-HP: pair, push/pull, snapshot, foto, prefs
│   └── migration             # pindah data HP→HP via HTTP lokal
├── ui
│   ├── navigation            # ~140 route
│   ├── screens               # kasir, produk, riwayat, shift, customer order, modifier
│   └── barcode               # scanner activity
├── util                      # 71 util: harga, pajak, struk, backup, lisensi, Excel
├── viewmodel                 # state layar
└── worker                    # CloudSyncWorker
```

---

## 2. Alur start aplikasi (cold start)

`[KODE]` dari `KasgoApplication.onCreate` dan `MainActivity.onCreate`:

```
1. Application.onCreate()
   ├─ cek Google Play Services (wa4.d)
   │   ├─ tersedia  → Firebase Crashlytics aktif + set custom key device_id/device_name
   │   └─ tidak     → Crashlytics dimatikan, lanjut
   ├─ buka Room (KasgoDatabase singleton)
   │   └─ jika versi data di prefs > versi aplikasi → init DB DILEWATI (proteksi downgrade)
   └─ jalankan coroutine inisialisasi (w24/dx4)

2. MainActivity.onCreate()
   ├─ DeviceLicenseManager.h(context)  → siapkan device_id stabil
   ├─ CloudSyncClient.activeDeviceId = device_id
   ├─ edge-to-edge / window insets (Compose)
   ├─ setContent { KasgoTheme { KasgoNavigation(...) } }
   ├─ daftarkan WorkManager CloudSyncWorker (periodic 15 menit)
   ├─ tangani intent VIEW file .kasgo → PendingRestoreFile (restore backup saat app dibuka dari file manager)
   └─ ScannerInputManager: semua KeyEvent dicegat dulu → input barcode gun/Bluetooth tanpa fokus field
```

**Proteksi downgrade**: kalau `Data v<N>` di SharedPreferences lebih tinggi daripada versi aplikasi, database tidak dibuka dan aplikasi menampilkan layar perawatan. Ini mencegah data versi baru dirusak versi lama. `[KODE]`

**Gerbang lisensi** terjadi setelah UI hidup (bukan sebelum DB): layar `activation` / `login` / `setup_owner` ditentukan oleh status sesi dan lisensi. Detail di §8.

---

## 3. Login, peran, dan sistem izin

### 3.1 Akun dan sesi

| Aspek | Implementasi |
|---|---|
| Peran | `OWNER`, `KASIR` (enum `UserRole`) |
| Login | username + PIN 4–6 digit |
| Penyimpanan PIN | `pinHash` + `pinSalt`; hash **SHA-256** (`PinHasher`) |
| Sesi | SharedPreferences `kasgo_session`: `is_logged_in`, `current_user_id`, `current_username`, `current_full_name`, `current_user_role`, `last_activity`, `remember_me` |
| First run | route `setup_owner` (buat owner pertama) |
| Manajemen user | route `user_management`, `user_form`, `user_form/{userId}`; foto user, nomor HP, aktif/nonaktif, tidak bisa hapus diri sendiri |

`[KODE]` untuk semua baris di tabel.

### 3.2 Izin menu (dua lapis)

1. **Menu utama** - tabel `menu_permissions` dengan matriks CRUD per peran. Daftar menu default (`MenuList.ALL_MENUS`):
   `home, kasir, products, categories, stock, expenses, transactions, customers, customer_orders, suppliers, purchase_orders, reservations, reports, settings` (+ `ingredient_menu` untuk Bahan Baku).
2. **Sub-menu / aksi sensitif** - tabel `sub_menu_permissions`, enum operasi `ACCESS, CREATE, READ, UPDATE, DELETE`. Contoh yang terbaca:
   - `reports/*` - 29 laporan punya izin masing-masing (default kasir: sebagian besar `false`, laporan penjualan `true`).
   - `kasir.pay_outside_drawer` - "Bayar dari Luar Laci (Sumber Dana)" default `false` untuk kasir.
   - `ingredient_menu.view_cost` - "Lihat Harga Modal" default `false` untuk kasir.
   - `settings.backup_restore` default `false` untuk kasir; `settings.payment_methods`, `receipt_settings`, `bluetooth_printer` default `true`.

Default permission di-seed dari `MenuList.a()` dan `SubMenuList.a()` saat database dibuat/di-migrasi. `[KODE]`

**Efeknya:** menu yang tidak diizinkan tetap ada route-nya tetapi tidak dirender; aksi dicek lagi di ViewModel (`Akses Ditolak` ditemukan di source manajemen user). `[KODE/INFERENSI]`

### 3.3 Feature flags (bukan izin, tapi saklar fitur)

SharedPreferences `kasgo_feature_flags` `[KODE]`:

| Key | Arti |
|---|---|
| `business_mode` | `retail_only` (varian retail; di F&B umumnya mode penuh) |
| `enable_customers` | tampilkan modul pelanggan |
| `enable_credit_system` | aktifkan piutang/limit kredit |
| `enable_price_tiers` | harga bertingkat (warisan retail) |
| `enable_table_reservation` | modul reservasi meja (default **true**) |

Saklar lain di `kasgo_business_settings`: `business_type` (Retail Saja / Retail + Grosir), `nearing_expiry_days` (ambang peringatan expired).

---

## 4. Peta navigasi

Sumber: kelas navigasi `ux4.java` (hasil decompile `KasgoNavigationKt`). Total ±176 string route, **36 di antaranya halaman laporan**. Dikelompokkan:

### 4.1 Onboarding & akun
`login` · `setup_owner` · `activation` · `logout_options` · `user_management` · `user_form` · `user_form/{userId}` · `menu_permissions`

### 4.2 Kasir & transaksi
`kasir` · `receipt_preview/{transactionId}` · `payment` (layar konfirmasi) · `open_shift` · `close_shift/{shiftId}` · `shift_detail/{shiftId}` · `cash_status` · `transactions` · `transaction_detail/{transactionId}` · `refund_confirmation/{transactionId}` · `refund_success/{refundTransactionId}` · `partial_refund` (lewat route refund) · `table_selection` · `table_management` · `table_form` · `table_form/{tableId}`

### 4.3 Katalog produk
`products` · `product_detail/{productId}` · `add_product` · `edit_product/{productId}` · `product_import` · `product_modifiers/{productId}` · `product_batches/{productId}` · `batch_detail/{batchId}` · `batch_product_select` · `view_batch` · `barcode_print` · `categories` · `add_category` · `edit_category/{categoryId}` · `bulk_edit_category/{ids}` · `bulk_edit_price/{ids}` · `bulk_edit_minstock/{ids}` · `bulk_edit_status/{ids}` · `bundles` · `add_bundle` · `edit_bundle/{bundleId}` · `modifiers` · `add_modifier` · `edit_modifier/{groupId}` · `modifier_option_ingredient/{optionId}`

### 4.4 Stok & bahan baku
`stock` · `add_stock` · `stock_adjustment` · `stock_adjustment_form/{productId}` · `stock_history` · `product_stock_report/{productId}` · `low_stock` · `expiring_products` · `ingredients` · `ingredient_form` · `ingredient_form/{ingredientId}` · `ingredient_detail/{ingredientId}` · `ingredient_categories` · `ingredient_menu` · `ingredient_low_stock` · `ingredient_out_of_stock` · `mix_recipe_form/{mixIngredientId}`

### 4.5 Pembelian, supplier, konsinyasi
`suppliers` · `supplier_form/{supplierId}` · `supplier_detail/{supplierId}` · `supplier_payment_history/{supplierId}` · `supplier_debt_payment/{debtId}` · `supplier_returns` · `supplier_return_form/{grId}` · `purchase_orders` · `purchase_order_detail/{poId}` · `receive_goods/{poId}` · `purchase_receipt_preview/{poId}` · `consignments` · `consignment_settlement/{poId}` · `consignment_settlement_detail/{settlementId}` · `consignment_return/{poId}`

### 4.6 Pelanggan, pre-order, reservasi
`customers` · `customers_list` · `customer_form/{customerId}` · `customer_detail/{customerId}` · `customer_import` · `customer_points` · `debt_list/{customerId}` · `customer_debt_list` · `debt_payment/{debtId}` · `overdue_debts` · `customer_transaction_history/{customerId}` · `customer_payment_history/{customerId}` · `customer_orders` · `customer_order_detail/{orderId}` · `reservations` · `reservation_form` · `reservation_form/{reservationId}`

### 4.7 Keuangan & pengeluaran
`expenses` · `add_expense` · `edit_expense/{expenseId}` · `fee_types` · `fee_type_form` · `fee_type_form/{feeTypeId}` · `order_type_settings` · `loss_making` · `promos` · `add_promo` · `edit_promo/{promoId}` · `loyalty_settings` · `loyalty_product_selection/{filterMode}`

### 4.8 Pengaturan & sistem
`settings` · `business_settings` · `store_switch` · `payment_methods` · `add_payment_method` · `edit_payment_method/{methodId}` · `receipt_settings` · `printer_setup/{role}` · `document_number_settings` · `queue_number_settings` · `about` · `changelog` · `announcements` · `backup_cloud` · `backup_history` · `all_branches` · `add_device` · `device_transfer` · `migration_source` · `migration_target` · `cloud_restore_onboarding` · `adopt_existing_data` · `reset_data_uji_coba` · `simpan_data` · `pulihkan_data_lama` · `stiker` · `struk` · `kitchenInstructions` · `tier_locked/{route}`

### 4.9 Laporan (36 halaman)
`report/executive_summary` · `report/sales_period` · `report/product_sales` · `report/variant_sales` · `report/bundle_sales` · `report/modifier_sales` · `report/category_sales` · `report/order_type` · `report/user_sales` · `report/detailed_sales` · `report/best_worst_performers` · `report/payment_method` · `report/cash_flow` · `report/profit_loss` · `report/product_margin` · `report/tax_report` · `report/fee_report` · `report/expense_period` · `report/expense_category` · `report/purchase_period` · `report/supplier_debt` · `report/supplier_payment` · `report/customer_debt` · `report/customer_debt_payment` · `report/customer_sales` · `report/customer_loyalty` · `report/stock_status` · `report/ingredient_stock_status` · `report/ingredient_usage` · `report/ingredient_cogs` · `report/ingredient_transaction` · `report/batch_expiry` · `report/shift_history` · `report/cancelled_open_orders` · `report/consignment` · `report/consignment_settlement`
---

## 5. Modul dan alur fitur

Bagian ini menjelaskan setiap modul seperti dipakai kasir/owner, plus apa yang terjadi di belakangnya.

### 5.1 Kasir - alur transaksi dari buka sampai struk

**Layar:** `kasir` → `PaymentConfirmationScreen` → `receipt_preview/{transactionId}`.

Alur normal (label & field: **KODE**, urutan eksekusi: **INFERENSI**):

1. **Pilih tipe pesanan.** `DINE_IN`, `TAKEAWAY`, `DELIVERY` (tabel `order_types`, ada `commissionPercentage` per tipe untuk platform online). Opsional nomor meja (`table_selection`) dan nomor antrian.
2. **Cari & tambah produk.** Kategori, favorit, pencarian, scan barcode (kamera atau scanner gun). Menambah item membuka pilihan:
   - **Varian** (sampai 2 level: `variant1Type/Value`, `variant2Type/Value`),
   - **Satuan** (`product_units`: konversi, harga jual per satuan, min order qty),
   - **Modifier/add-on** (grup dengan `minSelection`/`maxSelection`/`isRequired`, opsi berharga & punya HPP sendiri),
   - **Paket/bundle** (komponen dengan qty, harga paket, penyesuaian varian),
   - **Catatan** per item.
3. **Harga item dihitung berlapis** (urutan prioritas terbaca dari `CartItem`):
   `harga khusus pelanggan` → `harga per tipe pesanan` → `happy hour` → `harga kredit` → `harga satuan/varian` → diskon item (% atau nominal).
4. **Keranjang:** subtotal, diskon transaksi (nominal/%), **pajak** (PPN/PB1, default PPN 11%, nama & rate bisa diubah; ada toggle pajak per open bill), **biaya tambahan** (multi fee: persen atau nominal, `fee_types`), **ongkir**, **pembulatan manual**.
5. **Bayar.** Layar konfirmasi mendukung:
   - **Split bill 3 mode:** per item, per nominal, per orang (`Bagi per Item`, `Bagi per Nominal`, `Bagi per Orang`).
   - **Multi pembayaran** (`transaction_payments`: amount, paidAmount, changeAmount, payerName, assignedItemIds) - satu transaksi bisa dicicil beberapa metode/nama pembayar.
   - **QRIS:** metode pembayaran punya flag `isQRIS`, gambar QRIS statis (`qrisImagePath`) dan string QRIS (`qrisStaticString`); helper `QRISHelper` menyusun payload EMVCo (tag `000201`, `010211/010212`, `5802ID`, nominal) untuk QR dinamis.
   - **Poin loyalitas:** tukar poin (`Poin Ditukar`, `Saldo Poin`) dan dapat poin.
   - **Piutang:** sisa bayar jadi `customer_debts` (butuh modul pelanggan & limit kredit).
   - **Uang diterima → kembalian**, atau pembayaran pas.
6. **Validasi stok.** Kalau stok kurang, transaksi ditolak dengan pesan `Stok tidak cukup! Stok tersedia: <n>` (helper `v05`); produk dengan `isStockTracked = false` dilewati.
7. **Simpan transaksi** (satu blok tulis):
   - `transactions` (total, pajak, diskon, fee, ongkir, pembulatan, kembalian, tipe `SALE`, `shiftId`, `documentNumber` TRX, `queueNumber`, `commissionAmount`),
   - `transaction_items` (harga sebelum diskon, diskon item, total modifier, komponen bundle, unit & qty dasar),
   - `transaction_payments`, `transaction_fees`,
   - update statistik `customers` (total transaksi, total belanja, last visit, poin),
   - `stock_history` untuk produk/varian/bahan (lihat §5.6), FEFO batch,
   - update total shift (`totalCashSales`, `totalNonCashSales`, `transactionCount`).
8. **Cetak.** Struk ke printer (auto-print mengikuti setting), **KOT** ke printer dapur (hanya item baru - `printedQuantity`/`lastPrintedAt`), label stiker bila diminta, dan buka laci kas (`openCashDrawer`).
9. **Selesai.** Struk bisa dipratinjau, dibagikan PDF/WhatsApp, atau dicetak ulang. Transaksi masuk outbox sync.

**Setting yang mengubah perilaku kasir** `[KODE]`:
`require_shift_for_kasir` (wajib buka shift sebelum transaksi), `payment_confirm_enabled` (konfirmasi sebelum bayar), `receipt_auto_print`, `receipt_show_cashier`, `receipt_show_loyalty_points`, `pay_outside_drawer` (sumber dana di luar laci, izin terpisah).

### 5.2 Open Bill (meja berjalan)

`[KODE field; urutan INFERENSI]`

- Meja dibuka → `open_orders` (tableNumber, orderType, customer opsional, queueNumber, diskon, pajak, fee, pembulatan, `createdByUserId`).
- Item ditambahkan bertahap ke `open_order_items` (33 kolom, termasuk `printedQuantity`, `bundleComponentsJson`, `modifiersJson`), sehingga **KOT bisa dicetak per batch** tanpa mencetak ulang item lama.
- Open bill bisa dibatalkan dengan alasan baku: `PELANGGAN_BATAL`, `SALAH_INPUT`, `LAINNYA` (`OpenOrderCancelReason`), tercatat siapa & kapan (`closedByUserId`, `cancelReason`).
- Tutup bill → dibuat transaksi penjualan, `open_orders.paidTransactionId` diisi.
- Laporan `report/cancelled_open_orders` menghitung bill batal (siapa, alasan, nilai).

### 5.3 Pre-Order (pesanan ambil di muka)

`[KODE]`

- `customer_orders` menyimpan: nomor `PRE-xxxx`, pelanggan + telepon, `pickupDate`, status, subtotal, diskon, pajak, fee, ongkir, total, `paidAmount` (DP), `remainingAmount`, `paymentStatus`, `reminderSent`, `transactionId`.
- Pembayaran DP dicatat di `customer_order_payments` (bisa multi pembayaran; `shiftId` mengikat ke shift).
- Saat pelanggan datang, order dijadikan transaksi kasir (`addToCustomerOrderId` membawa item ke keranjang), sisa bayar diselesaikan.
- **Pengingat otomatis:** `CustomerOrderReminderHelper` menjadwalkan notifikasi "Pesanan Diambil Hari Ini" dan "Pesanan Diambil Besok" beserta sisa bayar.
- Nomor dokumen memakai counter `PRE`.

### 5.4 Reservasi & meja

`[KODE]`

- `restaurant_tables`: nomor meja, area, kapasitas, status.
- `reservations`: tanggal/jam, jumlah tamu, nama & telepon, meja, status, catatan, tautan ke `openOrderId` bila tamu sudah datang.
- Route: `table_management`, `table_form`, `reservation_form`, `reservations`.
- Flag `enable_table_reservation` bisa mematikan seluruh modul.

### 5.5 Produk, varian, satuan, harga

**Data produk** (`products`, 26 kolom) `[KODE]`:
`name, price, purchasePrice, creditPrice, stock, minStock, unit, categoryId, barcode, photoPath, description, isFavorite, isStockTracked, allowDecimalQuantity, hasVariants, hasModifiers, isActive, batchYield, recipeMode, autoSyncHppFromRecipe, markupType, markupValue, deviceId`.

- **Varian** (`product_variants`): SKU, barcode sendiri, 2 level varian, harga/HPP/kredit sendiri, stok sendiri, `batchYield`, `recipeMode`.
- **Satuan** (`product_units`): nama unit, `conversionRate`, `isBaseUnit`, barcode, `sellingPrice`, `creditPrice`, `minOrderQty`. Harga satuan dihitung `PriceCalculator` (harga khusus unit, atau konversi × harga dasar).
- **Harga per tipe pesanan** (`order_type_prices`, `bundle_order_type_prices`): harga beda untuk dine-in/take away/delivery/platform.
- **Harga pelanggan** (`customer_pricing`): harga khusus atau diskon % per produk per pelanggan, dengan periode berlaku.
- **Happy hour** (`happy_hours`, `happy_hour_products`): rentang jam, hari aktif, scope (semua/kategori/produk), diskon % atau nominal.
- **Batch & expired** (`product_batches`): nomor batch, tanggal terima, expired, qty, HPP per batch, alert days, status aktif. Dipakai FEFO saat jual & laporan expired.
- **Kategori** (`categories`) dipakai bersama untuk produk, bahan, dan pengeluaran (`type` = product/ingredient/expense), dengan warna & ikon.
- **Bundle/paket** (`bundles`, `bundle_items`): paket berisi produk dengan qty; stok memotong komponen; laporan penjualan paket & "paket dijual rugi".
- **Modifier** (`modifier_groups`, `modifier_options`): grup wajib/opsional, min/max pilih, harga & HPP opsi; opsi bisa memotong bahan (`modifier_option_ingredients`).

**Operasi massal:** import produk dari Excel/CSV (`product_import`), termasuk aturan varian (baris pertama = produk utama, baris berikutnya = varian dengan barcode berbeda; barcode minimal 8 karakter), kolom batch/expired, dan validasi per baris dengan pesan error. Bulk edit: harga, kategori, min stok, status aktif. Cetak barcode (`barcode_print`) ke label printer atau PDF.

### 5.6 Stok, batch, dan ledger

`[KODE]`

Semua pergerakan stok dicatat di `stock_history`:
`productId/variantId` atau `ingredientId`, `operationType`, `referenceType/referenceId`, `quantityAdded`, `previousStock`, `newStock`, `batchId`, `costPrice`, `notes`, `deviceId`.

Nilai `operationType` yang terbaca: `SALE`, `REFUND`, `PURCHASE`, `PURCHASE_ORDER`, `CONSIGNMENT`, `ADJUSTMENT`, `STOCK_OPNAME`, `DAMAGED`, `EXPIRED`.

- **Stok produk = hasil rekonsiliasi ledger.** Query pemeliharaan: `UPDATE products SET stock = (SELECT COALESCE(SUM(quantityAdded),0) FROM stock_history WHERE productId = ?)`. Sama untuk varian & bahan. `[KODE]`
- **FEFO:** pemotongan batch mengurutkan `expiryDate IS NULL, expiryDate, receivedDate` dan hanya batch `isActive = 1` dengan qty > 0. `[KODE]`
- **Stock adjustment / opname:** form penyesuaian dengan alasan (rusak, expired, salah hitung), menghasilkan baris ledger baru, bukan menimpa stok.
- **Peringatan:** daftar `low_stock`, `expiring_products`, `ingredient_low_stock`, `ingredient_out_of_stock`; laporan `stock_status`, `batch_expiry`.
- **Kartu stok:** `product_stock_report/{productId}` dan `stock_history` menampilkan riwayat per produk/bahan.

### 5.7 Bahan baku, resep, dan HPP

`[KODE]`

- `ingredients`: nama, stok, min stok, satuan, harga pokok (`costPrice`), kategori, barcode, foto, `packSize`/`packUnit` (mis. 1 dus = 24 pcs), tipe.
- **Resep produk** (`recipe_ingredients`): produk/varian → bahan + qty. **Mix recipe** (`mix_recipe_ingredients`): bahan setengah jadi yang punya resep sendiri.
- **Modifier memotong bahan** lewat `modifier_option_ingredients`.
- **HPP otomatis:** `recipeMode` + `autoSyncHppFromRecipe`; saat pembelian diterima, HPP produk/bahan diperbarui sesuai metode `purchase_price_update_method`:
  `manual`, `last_price`, `weighted_average`, `fifo`; opsi `hpp_expiry_uses_batch_cost` memakai HPP batch saat expired.
- **Konsumsi bahan** dihitung per transaksi (produk terjual × resep + modifier + bundle), lalu dicatat sebagai pengurangan stok bahan dan muncul di `report/ingredient_usage`, `report/ingredient_transaction`, `report/ingredient_cogs`.
- `transaction_ingredient_exports`/`TransactionIngredientExport` menyediakan export bahan per transaksi (Excel/CSV).

### 5.8 Pembelian: PO → terima barang → hutang → retur → konsinyasi

`[KODE]`

**Alur reguler:**

1. **PO** (`purchase_orders`): nomor `PO`, supplier, tanggal, `expectedDate`, total, status `DRAFT → SUBMITTED → PARTIAL → COMPLETED` (atau `CANCELLED`), `type`.
2. **Terima barang** (`goods_receivings` + `goods_receiving_items`): nomor GR, diterima oleh, shift, qty per item (produk/bahan), harga beli, subtotal, **nomor batch & tanggal expired**, konversi satuan.
3. Efek otomatis:
   - batch baru di `product_batches` (jika produk batch),
   - `stock_history` tipe `PURCHASE`/`PURCHASE_ORDER`,
   - update HPP sesuai metode (last/weighted/fifo),
   - bila `paidAmount < total` → `supplier_debts` (hutang), `suppliers.currentDebt` naik,
   - status PO jadi PARTIAL/COMPLETED.
4. **Pembayaran hutang** (`supplier_debt_payments`): tunai (mengurangi kas shift) atau non-tunai, tercatat di riwayat pembayaran supplier.
5. **Retur supplier** (`supplier_returns`, `supplier_return_items`): qty retur per item/batch, alasan, mengurangi stok (ledger), mengurangi hutang atau menambah piutang supplier.
6. **Konsinyasi** (barang titip jual): PO bertipe konsinyasi → barang diterima tanpa dibayar; saat terjual dibuat **settlement** (`consignment_settlements`): total diterima, terjual, retur, sisa, dan `netPayableAmount` yang harus dibayar ke supplier. Ada receipt settlement & laporan konsinyasi.

Semua dokumen memakai penomoran otomatis: `PO`, `GR`, `SUP` (pembayaran supplier), `DBT` (hutang pelanggan), `EXP`, `TRX`, `PRE`, `CUST`.

### 5.9 Pelanggan: piutang, harga khusus, loyalitas

`[KODE]`

- `customers`: identitas + `creditLimit`, `currentDebt`, `totalPurchases`, `totalTransactions`, `lastTransactionDate`, `loyaltyPoints`, `code`, `notes`.
- **Piutang** (`customer_debts`): per transaksi, `debtAmount/paidAmount/remainingAmount`, jatuh tempo, nomor `DBT`, pembayaran (`customer_debt_payments`) terikat shift; daftar `overdue_debts`, laporan piutang & riwayat pembayaran.
- **Harga khusus** (`customer_pricing`) dan diskon per pelanggan.
- **Loyalitas** (`loyalty_settings`, `loyalty_points_history`): aktif/nonaktif, poin per rupiah, nilai tukar poin, batas kedaluwarsa, filter produk; riwayat `EARNED`/`REDEEMED` dengan saldo.
- **Tier pelanggan** dari analisis RFM: VIP/Gold/Silver/Bronze (`CustomerLoyaltyReport`), plus lifetime value & rata-rata order.
- **Import pelanggan** dari Excel/CSV: nama, telepon, email, alamat, perusahaan, NPWP, limit kredit, catatan; validasi kolom wajib & per baris.

### 5.10 Pengeluaran & kas kecil

`[KODE]`

- `expenses`: tanggal, nama, catatan, jumlah, kategori (kategori bersama tipe `expense`), user, nomor `EXP`, `isNonCash`, `receiptPath` (foto struk), `paymentMethodId`, `shiftId`.
- Pengeluaran **tunai** mengurangi kas shift; **non-tunai** tidak.
- Laporan: pengeluaran per periode & per kategori, arus kas (kas masuk/keluar), termasuk penjelasan contoh di UI ("Laporan 1 Jan tidak muncul karena belum ada uang masuk").

### 5.11 Shift kasir

`[KODE]`

- **Buka shift:** `openingBalance` + catatan; status `OPEN`, dicatat `openedAt`, `userId`, `deviceId`.
- **Selama shift:** transaksi tunai/non-tunai dihitung; kas masuk/keluar (`totalDeposits`, `totalWithdrawals`); pembayaran hutang pelanggan tunai; pembayaran supplier tunai; pengeluaran tunai; DP pre-order.
- **Tutup shift:** sistem menghitung `expectedBalance`, kasir memasukkan `closingBalance` → `variance` (LEBIH/KURANG), `closingNotes`, `transactionCount`.
- **Laporan tutup shift** (`OwnerShiftReportHelper`) berisi: kas laci, kas masuk lainnya, kas keluar, daftar transaksi, daftar pengeluaran, bahan terpakai selama shift, estimasi biaya, durasi shift, catatan kasir. Bisa dibagikan ke WhatsApp dan diekspor Excel.
- Setting `require_shift_for_kasir` menentukan apakah kasir wajib buka shift sebelum transaksi.
- Struk shift (`printShiftReceipt`) dan halaman `shift_detail`/`report/shift_history`.

### 5.12 Refund

`[KODE]`

- Dari detail transaksi → `refund_confirmation/{transactionId}` (refund penuh) atau partial refund per item.
- `refund_items` menyimpan item asal (`originalItemId`, `originalTransactionId`), qty, harga, subtotal, dan transaksi refund baru.
- Transaksi refund tercatat sebagai transaksi bertipe `REFUND` dengan `refundedTransactionId` & `refundReason`; kas/poin/stok dikembalikan lewat ledger (`REFUND`), dan laporan penjualan menghitung net.
- Layar sukses (`refund_success/{refundTransactionId}`) menyediakan struk refund.

### 5.13 Laporan (36 halaman, 29 sub-menu resmi)

Deskripsi diambil dari layar Reports (`o6a`) `[KODE]`:

**Penjualan**
- **Executive Summary** - ringkasan bisnis periode.
- **Penjualan Per Periode** - harian/mingguan/bulanan.
- **Penjualan Per Produk**, **Per Varian**, **Paket/Bundle**, **Add-on/Modifier**.
- **Penjualan Per Kategori** - kontribusi kategori.
- **Analisis Tipe Pesanan** - dine-in/take away/delivery.
- **Penjualan Per Pengguna** - performa kasir.
- **Penjualan Detail** - rincian per transaksi.
- **Best & Worst Performers** - produk terlaris/terburuk, hari terbaik/terburuk.

**Keuangan**
- **Metode Pembayaran** - analisis per metode.
- **Arus Kas** - kas masuk/keluar.
- **Laba Rugi (P&L)** - profit & loss statement.
- **Margin Produk** - profitabilitas per produk.
- **Laporan Pajak (PPN)** - DPP & pajak untuk pelaporan.
- **Laporan Biaya Tambahan** - ongkir, service charge, biaya custom.
- **Open Bill Dibatalkan** - siapa membatalkan & nilainya.
- **Riwayat Shift** - buka/tutup kasir + variance.

**Pengeluaran**
- **Pengeluaran Per Periode** & **Per Kategori**.

**Pembelian & Supplier**
- **Pembelian Per Periode**, **Hutang Supplier**, **Pembayaran Supplier**.

**Pelanggan**
- **Piutang Pelanggan**, **Riwayat Pembayaran Piutang**, **Penjualan Per Pelanggan**, **Customer Loyalty** (RFM & tier).

**Inventory**
- **Status Stok**, **Status Stok Bahan**, **Batch Expired/Mendekati Expired**.

**Bahan baku**
- **Penggunaan Bahan Baku**, **Analisis Biaya Bahan (COGS)**, **Bahan per Transaksi**.

**Konsinyasi**
- **Konsinyasi** (rekap per PO) & **Settlement Konsinyasi** (riwayat settlement).

### Daftar 36 halaman laporan

| Route | Isi |
|---|---|
| `report/executive_summary` | Overview bisnis periode |
| `report/sales_period` | Penjualan harian, mingguan, bulanan |
| `report/product_sales` | Performa penjualan tiap produk |
| `report/variant_sales` | Penjualan tiap varian |
| `report/bundle_sales` | Performa penjualan paket |
| `report/modifier_sales` | Penjualan add-on/modifier |
| `report/category_sales` | Kontribusi tiap kategori |
| `report/order_type` | Analisis tipe pesanan |
| `report/user_sales` | Performa kasir/pengguna |
| `report/detailed_sales` | Rincian penjualan per transaksi |
| `report/best_worst_performers` | Produk terlaris/terburuk, hari terbaik/buruk |
| `report/payment_method` | Analisis metode pembayaran |
| `report/cash_flow` | Kas masuk dan kas keluar |
| `report/profit_loss` | Laba rugi (P&L statement) |
| `report/product_margin` | Profitabilitas tiap produk |
| `report/tax_report` | DPP dan PPN untuk pelaporan pajak |
| `report/fee_report` | Ongkir, service charge, biaya custom |
| `report/expense_period` | Trend pengeluaran per periode |
| `report/expense_category` | Breakdown pengeluaran per kategori |
| `report/purchase_period` | Analisis pembelian per periode |
| `report/supplier_debt` | Hutang supplier outstanding |
| `report/supplier_payment` | Riwayat pembayaran supplier |
| `report/customer_debt` | Piutang pelanggan outstanding |
| `report/customer_debt_payment` | Riwayat penerimaan piutang |
| `report/customer_sales` | Performa penjualan per pelanggan |
| `report/customer_loyalty` | RFM dan tier VIP/Gold/Silver/Bronze |
| `report/stock_status` | Kondisi stok produk saat ini |
| `report/ingredient_stock_status` | Kondisi stok bahan saat ini |
| `report/ingredient_usage` | Ranking bahan paling banyak dipakai |
| `report/ingredient_cogs` | Biaya bahan per produk (resep x terjual) |
| `report/ingredient_transaction` | Detail penggunaan bahan per transaksi |
| `report/batch_expiry` | Batch expired dan mendekati expired |
| `report/shift_history` | Buka/tutup kasir dan variance |
| `report/cancelled_open_orders` | Open bill dibatalkan |
| `report/consignment` | Rekap barang titip jual per PO |
| `report/consignment_settlement` | Riwayat settlement konsinyasi |

Export: Excel (Apache POI) dan/atau CSV, dengan header judul, tanggal export, dan styling.

### 5.14 Struk & printer

**Tiga peran printer** `[KODE]`: **struk kasir**, **dapur (KOT)**, **stiker/label**.

Setting struk (`ReceiptSettings` + `PrinterConstants`):
- paper `58mm` / `80mm`; compact mode; font total besar; auto cut; logo (mode teks/gambar); cetak sebagai gambar (render bitmap); footer; tampilkan/tidak: alamat, pelanggan, diskon, pajak, ongkir, biaya tambahan, pembulatan, metode bayar, jumlah bayar, total item, nomor transaksi, nama kasir, poin loyalitas;
- buka laci kas otomatis; reset kanji (kompatibilitas printer Cina); QR review Google di struk.

**KOT**: format ESC/POS dengan markup `[C]` center, `[L]` left, `<b>`, `<font size='big'>`; memuat nomor antrian, meja, catatan, dan hanya item yang belum tercetak (`printKOTDelta`).

**Label/stiker**: mode ESC/POS & **TSPL**, ukuran kertas label, gap sensor, alignment, offset atas/kanan; stiker cup ukuran `40x30`, `50x25`, `50x30`; cetak barcode 1–2 kolom; export PDF label; test print.

**Lain-lain**: `printQrisSlip`, `printPurchaseReceipt`, `printSettlementReceipt`, `printShiftReceipt`, `printProductSalesReport`, `printIngredientUsageReport`, `printCustomerOrderReceipt`, `printRawText` (test/utility), `PrinterConnectionPool` (koneksi dipakai ulang per peran: struk/dapur/label), retry connect, dan pemetaan error printer (`PrinterErrorMapper`).

### 5.15 Backup & restore

`[KODE]`

- **File backup berekstensi `.kasgo`**, bisa dibuka dari file manager → aplikasi langsung menangkap intent `VIEW` dan menyiapkan restore (`PendingRestoreFile`).
- **Format baru**: JSON berisi **54 kumpulan tabel** (`BackupDatabaseData`): users, products, variants, units, categories, batches, transactions, items, payments, fees, refunds, shifts, expenses, customers, debts, payments, pre-order, suppliers, PO, GR, retur, konsinyasi, promo/happy hour, modifier, resep, stok, pengaturan, izin menu, dll - plus `manifest.json`, foto, dan preferensi (`app_prefs_backup`).
- **Format lama terenkripsi** masih bisa diimpor: file dibaca sebagai teks, didekripsi `EncryptionHelper` (AES/GCM/NoPadding, key di AndroidKeyStore, alias `kasgo_backup_key`), maksimal 50 MB.
- **Auto-backup**: timestamp `last_silent_backup_at`, `last_backup_timestamp`; backup otomatis sebelum restore (`auto-pre-restore-kasgo-fnb-*`) dan sebelum reset/sync (`auto-pre-sync-kasgo-fnb-*`); riwayat backup (`backup_history`).
- **Deteksi file salah**: kalau user memilih APK/Excel/PDF/foto/video, aplikasi menolak dengan pesan spesifik; file dari aplikasi Kasgo lain (pos/care/laundry/bengkel/cell/rent) juga dikenali.
- Restore mematikan foreign key sementara (`PRAGMA foreign_keys = OFF`), memulihkan per tabel, dan menandai tabel opsional lama (mis. "table not available (old backup format)").

### 5.16 Migrasi HP → HP (tanpa cloud)

`[KODE]`

- Sumber: `MigrationServer` - **HTTP server lokal** dengan header wajib `X-Migration-Token`, endpoint:
  - `GET /migrate/info` → versi aplikasi, ukuran DB, jumlah foto,
  - `GET /migrate/data` → **ZIP** berisi `database.db` + folder gambar,
  - `POST /migrate/ack` → konfirmasi selesai.
- `MigrationBundler` menyusun ZIP; `MigrationRestorer` memulihkan di HP tujuan; `MigrationClient` mengunduh; `MigrationAssistant` memandu langkah + menyediakan unduh APK terbaru.
- Layar: `migration_source`, `migration_target`, `device_transfer`, `guided backup`.
- Cocok untuk pindah HP di tempat tanpa internet (hotspot/WiFi lokal).

### 5.17 Cloud sync multi-HP

`[KODE]`

Tujuan: satu toko, beberapa HP (HP utama + kasir tambahan) memakai data yang sama.

**Pairing** (`POST /sync/pair`): kirim `licenseId`, `deviceId`, `deviceName`, `appVersion`, `appCode=kasgo_fnb` → server balas `token`, `tenantId`, `deviceNo`. `deviceNo` menentukan:
- **blok ID**: `deviceNo × 1.000.000.000.000` diset sebagai `sqlite_sequence` tiap tabel, sehingga ID tidak bentrok;
- **kode kasir otomatis**: device 1 = A, 2 = B, dst (`CloudSyncManager.a`), dipakai sebagai prefix nomor dokumen.

**Siklus sync** (`CloudSyncManager.k`, periodik 15 menit + manual):
1. Cek lisensi & status langganan cloud (kalau langganan habis, sync berhenti dengan pesan).
2. Export preferensi ke `app_prefs_backup` (`kasgo_business_settings`, `kasgo_document_number`, `kasgo_feature_flags`, `kasgo_queue_number`, konfigurasi toko, order type).
3. **Snapshot awal** (sekali per tenant): upload isi tabel per chunk **400 baris** (`POST /sync/snapshot`).
4. **Push outbox**: baca `sync_outbox` (trigger mencatat setiap perubahan), kirim per batch **200 entri** (`POST /sync/push`) berisi `op` `UPSERT`/`DELETE` + payload kolom; sukses → hapus outbox.
5. **Pull**: ambil perubahan dari server per cursor (`GET /sync/...`), maksimal **15 halaman** per siklus otomatis (manual bisa sampai habis). Konflik diselesaikan dengan basis timestamp (`sync_pull_base`: `tbl, rowId, baseTs`) - mirip three-way merge; perubahan yang lebih baru menang, dan server bisa meminta `resyncNeeded`.
6. **Rekonsiliasi**: stok dihitung ulang dari `stock_history`, batch FEFO dirapikan, baris yatim dibersihkan, cache order type di-refresh.
7. **Foto**: `PhotoSync` memindai file gambar tiap **10 menit**, menghitung hash, upload yang baru (`/sync/photo/{id}`), unduh yang belum ada; progres "x foto".
8. Status disimpan di `sync_state` (token, tenant, deviceNo, cursor, flag).

**Kondisi khusus yang ditangani** (terbaca dari pesan & field):
- HP baru kosong + cloud berisi data → langsung alur restore (`needsFreshRestore`),
- lokal ada data + cloud milik device lain → minta keputusan user (`needsForeignWipeDecision`),
- konflik data → `needsMergeDecision`,
- token ditolak → pairing diputus, data lokal aman, user diberi tahu (`HP ini diputus dari cloud`),
- `resetPending` / `restorePending` / `resyncNeeded` mencegah sync berjalan di tengah operasi besar,
- `detachNotice` membedakan HP utama vs anak.
- Endpoint tambahan: `/sync/photos-index`, `/sync/reset-tenant`, `/sync/unpair-others`, `/sync/status`.

### 5.18 Lisensi, langganan, dan multi-cabang

`[KODE]` - seluruh endpoint terbaca di `DeviceLicenseApiService` (base `https://api.kasgo.id/`).

**Aktivasi & verifikasi**
- `POST api/v1/device/activate` - body: licenseId, deviceId, deviceName, deviceModel, androidVersion, appCode, appVersion.
- `GET api/v1/device/status/{device_id}`.
- `POST api/v1/device/verify` - balikan: `valid`, `licenseId`, `licenseToken`, `store` (id/nama/uuid), `subscription` (tier, status, deviceCount/quota, trialEndsAt, periodEndsAt, graceEndsAt), `isChild`, `parentLicenseId`, `isPlayLicense`, `lastSyncAt`.
- `POST api/v1/device/reactivate`, `POST api/v1/device/phone`.

**Token offline** (`LicenseTokenVerifier`, `LicenseGate`): token ditandatangani server; aplikasi menyimpan `license_token`, `last_verified_at`, `first_no_token_at`, `max_seen_iat`, dan menerapkan **grace period** saat offline. `max_seen_iat` mencegah token lama dipakai ulang dengan memundurkan jam perangkat.

**Langganan**
- `GET api/v1/subscription/offer` → `plans[]` (nama, `deviceQuota`, `priceMonthly`, `priceYearly`) + `payment` (bank, nomor rekening, atas nama).
- `POST api/v1/device/play/redeem` - tukar pembelian Play Billing (`productId`, `purchaseToken`, `purchaseType`, `transfer`), balikan tier/quota/grace/period.
- `POST api/v1/device/play/redeem` (subscription) → `PlaySubsRedeemData` (`tier`, `status`, `issued`, `graceEndsAt`, `periodEndsAt`, `deviceQuota`).
- `POST api/v1/store/subscription-payments` → riwayat pembayaran langganan.
- Status langganan di-cache di `CloudSubscriptionStore` (`kasgo_cloud_subscription`, status `active/expired`, tier, trial, grace).

**Multi-HP & cabang**
- `POST api/v1/store/join-code` → kode untuk menambah HP kasir.
- `POST api/v1/store/join` → HP anak gabung dengan kode.
- `POST api/v1/store/my-licenses` → daftar lisensi/cabang (`BranchLicense`: storeName, licenseId, isChild, isCurrent, activeOnOtherDevice, activeDeviceName).
- `POST api/v1/store/owner-join` → owner menggabungkan lisensi cabang.
- `POST api/v1/store/release-children` → melepas semua HP anak.
- Layar: `activation`, `add_device`, `all_branches`, `store_switch`, `tier_locked/{route}` (fitur terkunci per tier).

**Play Billing** produk terlihat di source: `kasgo_cloud_subscription`, `kasgo_device_license` (dan alur transfer lisensi antar perangkat).

### 5.19 Update, pengumuman, dan review

`[KODE]`

- **Cek versi**: `VersionCheckApiService.checkVersion` / `getAppVersions`; kalau versi baru tersedia, dialog update menampilkan changelog (`ReleaseNotesFormatter`), tombol unduh APK dari `kasgo.id/dl/fnb-release` (progress byte, status download disimpan di prefs `kasgo_app_update`), lalu instal via `REQUEST_INSTALL_PACKAGES`.
- **Pengumuman**: `AnnouncementApiService.getAnnouncements`, cache `announcement_prefs` + `read_ids`, badge belum dibaca, layar `announcements`.
- **Changelog**: route `changelog`, riwayat versi.
- **Google Review**: helper mem-parse Place ID atau link Google Maps (`g.page`, `goo.gl`, `google.com`) menjadi URL `search.google.com/local/writereview?placeid=...`; bisa dicetak sebagai QR di struk (`receipt_review_qr_enabled`) dan muncul sebagai ajakan "Bantu kami dengan ulasan di Google".
- **WhatsApp**: share struk/laporan via `wa.me`/`api.whatsapp.com` (dukungan `com.whatsapp` dan `com.whatsapp.w4b`).

---

## 6. Model data

### 6.1 Kelompok tabel (76 tabel, 71 entity)

**Master**
`products`, `product_variants`, `product_units`, `categories`, `modifiers` (`modifier_groups`, `modifier_options`, `modifier_option_ingredients`, `product_modifier_groups`), `bundles`, `bundle_items`, `bundle_order_type_prices`, `ingredients`, `ingredient_categories`, `recipe_ingredients`, `mix_recipe_ingredients`, `happy_hours`, `happy_hour_products`, `price_tiers`*, `order_types`, `order_type_prices`, `payment_methods`, `fee_types`, `restaurant_tables`.

**Transaksi**
`transactions`, `transaction_items`, `transaction_payments`, `transaction_fees`, `refund_items`, `open_orders`, `open_order_items`, `customer_orders`, `customer_order_items`, `customer_order_payments`, `reservations`, `shifts`, `expenses`, `document number` (prefs), `queue number` (prefs).

**Stok**
`stock_history`, `product_batches`, `ingredient_stock_history`, `goods_receivings`, `goods_receiving_items`, `goods_receiving_adjustments`, `purchase_orders`, `purchase_order_items`, `supplier_returns`, `supplier_return_items`, `consignment_settlements`, `consignment_settlement_items`.

**Relasi bisnis**
`customers`, `customer_debts`, `customer_debt_payments`, `customer_pricing`, `loyalty_settings`, `loyalty_points_history`, `redemption_products`*, `redemption_promos`*, `suppliers`, `supplier_debts`, `supplier_debt_payments`.

**Pengguna & izin**
`users`, `menu_permissions`, `sub_menu_permissions`.

**Sinkronisasi & sistem**
`sync_outbox`, `sync_state`, `sync_pull_base`, `sync_photos`, `sync_flags`, `app_prefs_backup`,
plus tabel internal WorkManager: `WorkSpec`, `WorkName`, `WorkTag`, `WorkProgress`, `Dependency`, `SystemIdInfo`, `Preference`, `room_master_table`.

`*` = tabel ada di DDL tetapi tidak punya entity khusus di build ini; kemungkinan sisa warisan varian retail (harga bertingkat & redemption) yang tidak diekspos di UI F&B. `[INFERENSI]`

### 6.2 Relasi inti

```
categories 1─n products 1─n product_variants
products 1─n product_units / product_batches / order_type_prices
products n─n ingredients   (recipe_ingredients)
products n─n modifier_groups (product_modifier_groups)
bundles 1─n bundle_items ─n products

transactions 1─n transaction_items
transactions 1─n transaction_payments / transaction_fees
transactions 1─n refund_items (via refundTransactionId)
transactions n─1 shifts / users / customers
transactions 1─n stock_history (referenceType='TRANSACTION')

open_orders 1─n open_order_items
open_orders 0..1─1 transactions (paidTransactionId)

customer_orders 1─n customer_order_items / customer_order_payments
customer_orders 0..1─1 transactions

purchase_orders 1─n purchase_order_items
purchase_orders 1─n goods_receivings 1─n goods_receiving_items
goods_receiving_items 1─0..1 product_batches
purchase_orders 1─0..1 consignment_settlements 1─n consignment_settlement_items

customers 1─n customer_debts 1─n customer_debt_payments
customers 1─n customer_pricing / loyalty_points_history
suppliers 1─n supplier_debts 1─n supplier_debt_payments / purchase_orders
```

### 6.3 Konvensi data

- **Uang** disimpan `REAL` (double) - bukan integer sen.
- **Waktu** disimpan `INTEGER` epoch milliseconds (`System.currentTimeMillis()`); sebagian tanggal dokumen berupa `yyyy-MM-dd` string.
- **JSON di kolom teks**: `modifiersJson`, `bundleComponentsJson`, `feesJson`, `additionalFeesJson`, `assignedItemIds` - dipakai untuk snapshot isi item agar struk/laporan tetap akurat walau master berubah.
- **deviceId** ada di hampir semua tabel transaksi untuk melacak asal HP.
- **Soft data**: `isActive`, bukan delete fisik, untuk produk/pelanggan/supplier; delete tetap ada untuk baris anak.
- **Nomor dokumen** disimpan di prefs `kasgo_document_number` dengan counter & tanggal reset per jenis (`TRX`, `PRE`, `PO`, `CUST`, `DBT`, `EXP`, `SUP`), mode reset `NEVER` / harian (`yyyyMMdd`) / bulanan (`yyyyMM`), plus prefix kasir per device.

---

## 7. Background jobs dan notifikasi

`[KODE]`

| Job | Pemicu | Isi |
|---|---|---|
| `CloudSyncWorker` (`cloud_sync_periodic`) | WorkManager periodik **15 menit** (flex 5 menit) | push outbox, snapshot, pull, foto |
| `cloud_sync_now` | manual dari layar Cloud | sync satu kali |
| Pemindaian foto | tiap **10 menit** saat sync | hash & upload foto baru |
| Pengingat pesanan | WorkManager/notification | "Pesanan Diambil Hari Ini/Besok", sisa bayar, tap → detail pre-order |
| Update harian | saat app dibuka | cek versi & pengumuman (cache) |

Tidak ada service foreground permanen; aplikasi tetap bisa jualan tanpa WorkManager berjalan (transaksi lokal).

---

## 8. Keamanan dan privasi (apa adanya, bukan rekomendasi)

`[KODE]`

- **Database tidak terenkripsi**: tidak ada SQLCipher/`SupportOpenHelperFactory`; file `database.db` di storage internal aplikasi. Perlindungan bergantung pada sandbox Android + `allowBackup=false` (`backup_rules.xml` kosong, `fullBackupContent` kosong).
- **PIN** di-hash SHA-256 + salt (bukan PBKDF2/bcrypt). `[KODE]`
- **Token lisensi** ditandatangani; verifikasi offline dengan grace period dan anti-rollback jam (`max_seen_iat`).
- **Backup lama** terenkripsi AES/GCM dengan key AndroidKeyStore; **backup baru** (format `.kasgo`) tidak terenkripsi - pesan error menyebut "format baru (non-encrypted)". `[KODE]`
- **Network**: `network_security_config` mengizinkan **cleartext HTTP** (`cleartextTrafficPermitted="true"`), kemungkinan untuk printer/server migrasi lokal. Endpoint utama tetap HTTPS.
- **Izin sensitif**: `REQUEST_INSTALL_PACKAGES` (self-update APK), kamera (scan & foto produk), Bluetooth (printer), `WRITE_EXTERNAL_STORAGE` hanya ≤ Android 9.
- **Firebase**: Crashlytics mengirim device_id/device_name sebagai custom key; analytics dimatikan di manifest.
- **Root detection**: string `/system/xbin/su`, `Superuser.apk` muncul dari library pihak ketiga - bukan modul proteksi aplikasi yang jelas. `[INFERENSI]`

---

## 9. Batas analisis ini

1. **Bukan source resmi.** Ini hasil decompile APK (jadx 1.5.1 + apktool 2.9.3). Kode Kotlin asli sudah dikompilasi & diobfuscate R8; nama method/kelas banyak berubah (`a()`, `b()`, `p05`, `ux4`), dan sebagian method gagal didecompile (62 error, 354 method kompleks di zip bawaan).
2. **Alur disusun dari bukti**: string UI, DDL SQL, interface API, konstanta, dan badan method yang terbaca. Urutan eksekusi yang tidak terbaca utuh ditandai `[INFERENSI]`.
3. **Yang tidak diverifikasi**: perilaku runtime (tidak dijalankan di perangkat), isi respons server asli, harga/tier langganan aktual, dan semua yang bergantung pada backend `api.kasgo.id`/`sync.kasgo.id`.
4. **Angka** (jumlah route/tabel/kelas) dihitung dari hasil decompile build ini saja, bukan dokumentasi resmi.

---

## 10. Peta file kunci (untuk audit lanjutan)

| Topik | File |
|---|---|
| Startup | `KasgoApplication.java`, `MainActivity.java` |
| Navigasi | `ui/navigation/KasgoNavigationKt` (decompile: `defpackage/ux4.java`) |
| Database | `data/database/KasgoDatabase.java`, `KasgoDatabase_Impl.java` |
| Lisensi | `data/api/DeviceLicenseRepository.java`, `DeviceLicenseApiService.java`, `util/LicenseGate.java`, `LicenseTokenVerifier.java` |
| Langganan | `data/api/*Offer*`, `Play*`, `sync/cloud/CloudSubscription.java`, `CloudSubscriptionStore.java` |
| Sync | `sync/cloud/CloudSyncManager.java`, `CloudSyncClient.java`, `CloudPull.java`, `CloudRestore.java`, `PrefsSync.java`, `PhotoSync.java` |
| Migrasi | `sync/migration/MigrationServer.java`, `MigrationBundler.java`, `MigrationRestorer.java`, `MigrationClient.java` |
| Backup | `util/BackupHelper.java`, `BackupDatabaseData.java`, `BackupSettings.java`, `SimpleBackup.java`, `EncryptionHelper.java` |
| Kasir & harga | `data/model/CartItem.java`, `util/PriceCalculator.java`, `util/TaxSettings.java`, `util/DiscountAllocatorKt.java`, `util/SplitBillCalculator.java`, `util/CustomerPriceCalculator.java` |
| Shift | `data/entity/Shift.java`, `util/ActiveShiftHelper.java`, `util/OwnerShiftReportHelper.java` |
| Stok | `data/entity/StockHistory.java`, `ProductBatch.java`, `CloudPull.java` (rekonsiliasi) |
| Resep/HPP | `util/PurchasePriceUpdateHelper.java`, `data/entity/RecipeIngredient.java`, `MixRecipeIngredient.java` |
| Printer | `util/printer/ReceiptPrinter.java`, `KOTPrinter.java`, `LabelPrinter.java`, `EscPosUtils.java`, `PrinterConnectionPool.java`, `ReceiptSettings.java` |
| Laporan | `data/dao/*Report*.java` (73 model baris), layar `o6a` |
| Import/export | `util/ExcelImportHelper.java`, `ExcelExporter.java`, `CSVHelper.java`, `CustomerCSVHelper.java` |
| Keamanan | `util/PinHasher.java`, `EncryptionHelper.java`, `res/xml/network_security_config.xml`, `AndroidManifest.xml` |

---

*Dokumen ini dibuat otomatis dari hasil analisis source decompile. Versi aplikasi: 1.26.6 (12606). Tanggal analisis: 14 Desember 2026.*
