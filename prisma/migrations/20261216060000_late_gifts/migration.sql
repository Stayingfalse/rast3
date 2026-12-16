-- 16 Dec: "late gifts welcome": the Christmas (season year) a member said a
-- gift arriving after Christmas is fine; from the last-order date their list
-- comes first for "Pick up one nobody's gifted yet"
ALTER TABLE `User` ADD COLUMN `lateGiftsSeason` INTEGER NULL;
