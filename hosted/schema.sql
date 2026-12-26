CREATE TABLE notices(id INTEGER PRIMARY KEY,title TEXT,body TEXT,category TEXT);
--> statement-breakpoint
CREATE TABLE applications(id INTEGER PRIMARY KEY,name TEXT,email TEXT,programme TEXT,status TEXT DEFAULT 'Pending',UNIQUE(email,programme));
--> statement-breakpoint
CREATE TABLE tasks(id INTEGER PRIMARY KEY,subject TEXT,title TEXT,due TEXT,details TEXT);
--> statement-breakpoint
CREATE TABLE work(task INTEGER REFERENCES tasks(id),answer TEXT,score INTEGER,student INTEGER, PRIMARY KEY(task,student));
--> statement-breakpoint
CREATE TABLE roll(subject TEXT,day TEXT,present INTEGER,student INTEGER,PRIMARY KEY(subject,day,student));
--> statement-breakpoint
CREATE TABLE tickets(id INTEGER PRIMARY KEY,title TEXT,body TEXT,reply TEXT,student INTEGER DEFAULT 0);
--> statement-breakpoint
CREATE TABLE resources(id INTEGER PRIMARY KEY,subject TEXT,title TEXT,body TEXT);
--> statement-breakpoint
CREATE TABLE ledger(id INTEGER PRIMARY KEY,amount INTEGER,day TEXT,student INTEGER DEFAULT 0);
--> statement-breakpoint
CREATE TABLE activity(id INTEGER PRIMARY KEY,actor TEXT NOT NULL,action TEXT NOT NULL,student INTEGER,created TEXT DEFAULT CURRENT_TIMESTAMP);
--> statement-breakpoint
CREATE TABLE sessions(user TEXT PRIMARY KEY,role TEXT,student INTEGER,expires INTEGER);
--> statement-breakpoint
CREATE TABLE initialized(id INTEGER PRIMARY KEY);
