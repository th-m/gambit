//! Plays The midnight watch on a simulated clock and prints every seat's view as the
//! match moves, one JSON array a line. The score tests read it.
//! Usage: hunt_views <seats> <seed>
use gambit_rules::Game;
use serde_json::{Value, json};

struct Match {
    game: Game,
    seats: usize,
    sent: usize,
}

impl Match {
    fn view(&self, seat: usize) -> Value {
        self.game.view(&format!("seat-{seat}")).unwrap()
    }
    fn print(&self) {
        let views: Vec<_> = (0..self.seats).map(|i| self.view(i)).collect();
        println!("{}", json!(views));
    }
    fn send(&mut self, seat: usize, mut cmd: Value, now: u64) {
        self.sent += 1;
        cmd["id"] = json!(format!("move-{}", self.sent));
        cmd["code"] = json!("WATCH2");
        cmd["revision"] = json!(self.game.revision);
        self.game
            .submit_at(&format!("seat-{seat}"), &cmd, true, now)
            .unwrap();
    }
}

fn main() {
    let mut args = std::env::args()
        .skip(1)
        .map(|a| a.parse::<u64>().expect("a number"));
    let seats = args.next().expect("seats") as usize;
    let mut dice = args.next().expect("seed");
    let mut roll = |n: usize| {
        dice = dice
            .wrapping_mul(6364136223846793005)
            .wrapping_add(1442695040888963407);
        (dice >> 33) as usize % n
    };
    let defaults: Value =
        serde_json::from_str(include_str!("../../../preview/variant-defaults.json")).unwrap();

    let mut game = Game::create_lobby("WATCH2", "seat-0", roll(1 << 30) as u64).unwrap();
    game.enable_table();
    let mut m = Match {
        game,
        seats,
        sent: 0,
    };
    m.send(0, json!({"type":"confirm","name":"Player 0"}), 0);
    m.send(
        0,
        json!({"type":"settings","size":seats,"variant":defaults["hunt"]}),
        0,
    );
    for i in 1..seats {
        m.send(i, json!({"type":"join"}), 0);
        m.send(i, json!({"type":"confirm","name":format!("Player {i}")}), 0);
    }
    m.print();
    m.send(0, json!({"type":"start"}), 0);
    m.print();

    while !m.game.finished() {
        let decision = m.view(0)["decision"].clone();
        let now = decision["startedAt"].as_u64().unwrap() + 1;
        // Nobody answers in seat order, and the first to speak can settle a public step.
        let first = roll(seats);
        for i in (0..seats).map(|i| (i + first) % seats) {
            let v = m.view(i);
            if v["decision"]["id"] != decision["id"] {
                break;
            }
            if v["actions"][0] != "respond" {
                continue;
            }
            let choice = roll(v["variantView"]["options"].as_array().unwrap().len());
            m.send(
                i,
                json!({"type":"respond","choice":choice,"wave":v["variantView"]["wave"],
                    "decision":v["decision"]["id"],"prompt":v["decision"]["prompt"]}),
                now,
            );
            // Large tables are slow to print. One early answer a step is enough there.
            if seats <= 12 || i == first || m.view(i)["decision"]["id"] != decision["id"] {
                m.print();
            }
        }
        if let Some(at) = decision["closesAt"].as_u64() {
            m.game.advance_at(at).unwrap();
            m.print();
        }
        assert_ne!(
            m.view(0)["decision"]["id"],
            decision["id"],
            "the table is stuck"
        );
    }
}
