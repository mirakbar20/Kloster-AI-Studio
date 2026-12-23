use super::turns::ProviderTurn;
use crate::db::Database;
use crate::error::CommandResult;
use rusqlite::params;

/// Where the turn produced by one model request of a task is kept until the task ends. A database
/// trigger removes the turns once the task is completed, failed or cancelled.
#[derive(Clone)]
pub(crate) struct TurnRecord {
    pub database: Database,
    pub run_id: String,
    pub attempt_id: String,
}

impl TurnRecord {
    pub fn save(&self, turn: &ProviderTurn) -> CommandResult<()> {
        let turn = serde_json::to_string(turn)?;
        self.database.with_connection(|connection| {
            connection.execute(
                "UPDATE agent_model_requests SET provider_turn_json = ?1
                 WHERE id = ?2 AND run_id = ?3 AND status = 'in_flight'",
                params![turn, self.attempt_id, self.run_id],
            )?;
            Ok(())
        })
    }

    pub fn forget_all(&self) -> CommandResult<()> {
        self.database.with_connection(|connection| {
            connection.execute(
                "UPDATE agent_model_requests SET provider_turn_json = NULL WHERE run_id = ?1",
                params![self.run_id],
            )?;
            Ok(())
        })
    }
}

pub(crate) fn load_turns(database: &Database, run_id: &str) -> CommandResult<Vec<ProviderTurn>> {
    database.with_connection(|connection| {
        let rows = connection
            .prepare(
                "SELECT provider_turn_json FROM agent_model_requests
                 WHERE run_id = ?1 AND provider_turn_json IS NOT NULL",
            )?
            .query_map(params![run_id], |row| row.get::<_, String>(0))?
            .collect::<Result<Vec<_>, _>>()?;

        Ok(rows
            .iter()
            .filter_map(|row| serde_json::from_str(row).ok())
            .collect())
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::types::ProviderId;
    use serde_json::json;

    const RUN_ID: &str = "run-1";

    fn database() -> Database {
        let database = Database::open_in_memory().expect("database");
        database
            .with_connection(|connection| {
                connection.execute_batch(
                    "INSERT INTO projects (id, name, root_path, created_at, updated_at, last_opened_at)
                     VALUES ('project', 'Demo', '/tmp/demo', 1, 1, 1);
                     INSERT INTO chats (id, project_id, title, created_at, updated_at)
                     VALUES ('chat', 'project', 'Chat', 1, 1);
                     INSERT INTO agent_runs (id, chat_id, goal, mode, provider, model_id, status, step_count, created_at, updated_at, workflow_kind)
                     VALUES ('run-1', 'chat', 'Goal', 'agent', 'google', 'model', 'executing_model', 0, 1, 1, 'durable');
                     INSERT INTO agent_model_requests (id, run_id, model_turn_index, attempt_number, status, client_request_id, request_hash, created_at)
                     VALUES ('done', 'run-1', 1, 1, 'succeeded', 'c1', 'h1', 1),
                            ('current', 'run-1', 2, 1, 'in_flight', 'c2', 'h2', 1);",
                )?;
                Ok(())
            })
            .expect("seed");
        database
    }

    fn record(database: &Database, attempt_id: &str) -> TurnRecord {
        TurnRecord {
            database: database.clone(),
            run_id: RUN_ID.to_string(),
            attempt_id: attempt_id.to_string(),
        }
    }

    fn turn() -> ProviderTurn {
        ProviderTurn {
            provider: ProviderId::Google,
            model: "model".to_string(),
            call_ids: vec!["gemini_1".to_string()],
            items: vec![json!({ "functionCall": { "name": "plan" }, "thoughtSignature": "c2ln" })],
            prefix: None,
        }
    }

    #[test]
    fn keeps_the_turn_of_the_request_in_flight() {
        let database = database();
        record(&database, "current").save(&turn()).expect("save");
        assert_eq!(load_turns(&database, RUN_ID).expect("load"), vec![turn()]);

        record(&database, "current").forget_all().expect("forget");
        assert!(load_turns(&database, RUN_ID).expect("load").is_empty());
    }

    #[test]
    fn ignores_a_request_that_is_already_settled() {
        let database = database();
        record(&database, "done").save(&turn()).expect("save");
        assert!(load_turns(&database, RUN_ID).expect("load").is_empty());
    }

    #[test]
    fn removes_the_turns_only_when_the_task_ends() {
        for status in ["completed", "failed", "cancelled"] {
            let database = database();
            record(&database, "current").save(&turn()).expect("save");
            let set_status = |status: &str| {
                database
                    .with_connection(|connection| {
                        connection.execute(
                            "UPDATE agent_runs SET status = ?1 WHERE id = ?2",
                            params![status, RUN_ID],
                        )?;
                        Ok(())
                    })
                    .expect("status");
            };

            set_status("interrupted");
            assert_eq!(load_turns(&database, RUN_ID).expect("load").len(), 1);
            set_status(status);
            assert!(load_turns(&database, RUN_ID).expect("load").is_empty());
        }
    }
}
