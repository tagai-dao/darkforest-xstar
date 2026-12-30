-- 在已备份的 DF 专用库中执行。先停投影、API 和索引器，整段使用同一连接。
-- 执行前检查 SELECT DATABASE()。只在旧局独占排行榜时清理，保留表结构。
-- 必需表缺失或发生错误时请 ROLLBACK 并停止，不要继续执行。
SET @old_world = '0xfad1cddad97113e4c0335ff5a815955c21b2ddca';
START TRANSACTION;
SELECT DATABASE() AS target_db, chain_id, world_address, last_block
FROM df_indexer_state FOR UPDATE;

SELECT COUNT(*) = 1 AND SUM(chain_id = 56 AND LOWER(world_address) = @old_world) = 1
INTO @retire FROM df_indexer_state;
SELECT @retire AS matched_old_world;
DELETE FROM df_player_kill_stats WHERE @retire = 1;
DELETE FROM df_player_scores WHERE @retire = 1;
DELETE FROM df_players WHERE @retire = 1;
DELETE FROM df_reward_injections
WHERE @retire = 1 AND chain_id = 56 AND LOWER(world_address) = @old_world;
DELETE FROM df_reward_injection_totals
WHERE @retire = 1 AND chain_id = 56 AND LOWER(world_address) = @old_world;

-- 旧版本没有 df_rounds 表。
SET @sql = IF(EXISTS(SELECT 1 FROM information_schema.tables
  WHERE table_schema = DATABASE() AND table_name = 'df_rounds'),
  'DELETE FROM df_rounds WHERE @retire = 1 AND chain_id = 56 AND LOWER(world_address) = @old_world',
  'SELECT 0 AS rounds_table_absent');
PREPARE retire_round FROM @sql;
EXECUTE retire_round;
DEALLOCATE PREPARE retire_round;
DELETE FROM df_indexer_state
WHERE @retire = 1 AND chain_id = 56 AND LOWER(world_address) = @old_world;
SELECT @retire AS matched_old_world,
  (SELECT COUNT(*) FROM df_players) AS players_left,
  (SELECT COUNT(*) FROM df_player_scores) AS scores_left,
  (SELECT COUNT(*) FROM df_player_kill_stats) AS kills_left,
  (SELECT COUNT(*) FROM df_indexer_state) AS cursors_left,
  (SELECT COUNT(*) FROM df_reward_injections WHERE chain_id=56 AND LOWER(world_address)=@old_world) AS old_events_left,
  (SELECT COUNT(*) FROM df_reward_injection_totals WHERE chain_id=56 AND LOWER(world_address)=@old_world) AS old_totals_left;
-- 若 matched_old_world = 1 且其余六项均为 0，在本连接单独执行 COMMIT;
-- 否则执行 ROLLBACK; 并检查库和旧局地址。
