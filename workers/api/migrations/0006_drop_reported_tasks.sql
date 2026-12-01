-- Yarışma katılımcısındaki `completed_tasks` sütunu istemci beyanına açıktı ve
-- hiçbir zaman güvenilir biçimde doldurulmuyordu. Görevler artık sunucudaki
-- tamamlanmış odak oturumları ile hedef günlerinden hesaplandığı için sütun
-- kaldırılıyor.
ALTER TABLE challenge_participants DROP COLUMN completed_tasks;
