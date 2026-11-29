-- 29 Nov: the Christmas recap email when gifting closes (sent only once the owner approves its wording)
ALTER TABLE `EmailLog` MODIFY `kind` ENUM('CHECK_IN_NUDGE','SEASON_OPEN','GIFT_CHECK_IN','NEW_LISTS','ORGANISER_LIVE','ADMIN_STATUS','ORGANISER_DRIVE','WISHLIST_PROBLEM','NO_GROUP','ORGANISER_REFERRAL','SEASON_RECAP') NOT NULL;
