import type { LessonBlock, LessonPackage, LessonSection, QuizQuestion, SimPart } from '../../shared/lessonPackage';

/**
 * "Arduino from Zero": Lumen's own engineering pathway. The progression follows the
 * board → output → input → analog → sensors → projects order used by good beginner
 * Arduino courses; all text, code and diagrams here are original to Lumen.
 *
 * Every lesson has the same tabs (Overview · Wiring · Code · Specs · Practice) and carries
 * honest capability labels: what works offline, what the simulator covers, what needs
 * real hardware. Server-only import (seeded into lessons.content), not bundled in the app.
 */

export const ARDUINO_COURSE_ID = 'arduino-foundations';

const p = (text: string): LessonBlock => ({ type: 'p', text });
const h = (text: string): LessonBlock => ({ type: 'h', text });
const list = (...items: string[]): LessonBlock => ({ type: 'list', items });
const steps = (...items: string[]): LessonBlock => ({ type: 'list', items, ordered: true });
const tip = (text: string): LessonBlock => ({ type: 'callout', tone: 'tip', text });
const warn = (text: string): LessonBlock => ({ type: 'callout', tone: 'warning', text });
const safety = (text: string): LessonBlock => ({ type: 'callout', tone: 'safety', text });
const code = (src: string, caption?: string): LessonBlock => ({ type: 'code', language: 'cpp', code: src.trim(), caption });
const table = (head: string[], rows: string[][], caption?: string): LessonBlock => ({ type: 'table', head, rows, caption });
const diagram = (id: string, caption: string): LessonBlock => ({ type: 'diagram', diagram: id, caption });
const sim = (sketch: string, parts: SimPart[]): LessonBlock => ({ type: 'simulator', sketch: sketch.trim(), parts });
const exercise = (prompt: string, hint?: string, solution?: string): LessonBlock => ({ type: 'exercise', prompt, hint, solution });

interface Spec {
  overview: LessonBlock[];
  wiring?: LessonBlock[];
  code?: LessonBlock[];
  specs?: LessonBlock[];
  practice?: LessonBlock[];
  quiz?: QuizQuestion[];
  simulator?: boolean;
  hardware?: string[];
  internet?: string[];
}

function lesson(key: string, s: Spec): [string, LessonPackage] {
  const sections: LessonSection[] = [{ id: 'overview', blocks: s.overview }];
  if (s.wiring) sections.push({ id: 'wiring', blocks: s.wiring });
  if (s.code) sections.push({ id: 'code', blocks: s.code });
  if (s.specs) sections.push({ id: 'specs', blocks: s.specs });
  if (s.practice) sections.push({ id: 'practice', blocks: s.practice });
  return [
    `${ARDUINO_COURSE_ID}:${key}`,
    {
      courseId: ARDUINO_COURSE_ID,
      lessonKey: key,
      contentVersion: 1,
      sections,
      quiz: s.quiz,
      capabilities: {
        worksOffline: true,
        simulatorOffline: s.simulator ?? false,
        needsHardware: s.hardware ?? [],
        needsInternet: s.internet ?? [],
      },
    },
  ];
}

const q = (id: string, question: string, options: string[], answer: number, explanation: string): QuizQuestion => ({ id, question, options, answer, explanation });

const BLINK = `
void setup() {
  pinMode(LED_BUILTIN, OUTPUT);   // pin 13 drives the small "L" LED on the board
}

void loop() {
  digitalWrite(LED_BUILTIN, HIGH); // 5 V on the pin: LED on
  delay(1000);                     // wait one second
  digitalWrite(LED_BUILTIN, LOW);  // 0 V: LED off
  delay(1000);
}`;

const TRAFFIC = `
const int RED = 12;
const int AMBER = 11;
const int GREEN = 10;

void setup() {
  pinMode(RED, OUTPUT);
  pinMode(AMBER, OUTPUT);
  pinMode(GREEN, OUTPUT);
  Serial.begin(9600);
}

void show(int r, int a, int g, int ms) {
  digitalWrite(RED, r);
  digitalWrite(AMBER, a);
  digitalWrite(GREEN, g);
  delay(ms);
}

void loop() {
  Serial.println("Stop");
  show(HIGH, LOW, LOW, 3000);
  Serial.println("Get ready");
  show(HIGH, HIGH, LOW, 1000);
  Serial.println("Go");
  show(LOW, LOW, HIGH, 3000);
  Serial.println("Slow down");
  show(LOW, HIGH, LOW, 1000);
}`;

const BUTTON = `
const int BUTTON = 2;
const int LED = 13;

void setup() {
  pinMode(BUTTON, INPUT_PULLUP); // internal resistor holds the pin HIGH
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int state = digitalRead(BUTTON);
  if (state == LOW) {          // pressed: the button connects the pin to GND
    digitalWrite(LED, HIGH);
    Serial.println("Pressed");
  } else {
    digitalWrite(LED, LOW);
  }
  delay(50);                   // small pause also hides switch "bounce"
}`;

const KNOB = `
const int POT = A0;
const int LED = 13;

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int raw = analogRead(POT);              // 0 to 1023
  int waitMs = map(raw, 0, 1023, 50, 1000);
  Serial.print("Knob: ");
  Serial.print(raw);
  Serial.print("  blink every ");
  Serial.print(waitMs);
  Serial.println(" ms");
  digitalWrite(LED, HIGH);
  delay(waitMs);
  digitalWrite(LED, LOW);
  delay(waitMs);
}`;

const LIGHT = `
const int SENSOR = A0;   // LDR voltage divider
const int LAMP = 9;
const int DARK = 300;    // below this reading we call it "dark"

void setup() {
  pinMode(LAMP, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int light = analogRead(SENSOR);
  Serial.print("Light level: ");
  Serial.println(light);
  if (light < DARK) {
    digitalWrite(LAMP, HIGH);  // automatic lighting: on when dark
  } else {
    digitalWrite(LAMP, LOW);
  }
  delay(500);
}`;

const FADE = `
const int LED = 9;   // must be a PWM pin: 3, 5, 6, 9, 10 or 11

void setup() {
  pinMode(LED, OUTPUT);
}

void loop() {
  for (int level = 0; level <= 255; level += 5) {
    analogWrite(LED, level);   // duty cycle from 0% to 100%
    delay(30);
  }
  for (int level = 255; level >= 0; level -= 5) {
    analogWrite(LED, level);
    delay(30);
  }
}`;

const RGB = `
const int R = 9;
const int G = 10;
const int B = 11;

void colour(int r, int g, int b) {
  analogWrite(R, r);
  analogWrite(G, g);
  analogWrite(B, b);
}

void setup() {
  pinMode(R, OUTPUT);
  pinMode(G, OUTPUT);
  pinMode(B, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  Serial.println("Red");     colour(255, 0, 0);     delay(1000);
  Serial.println("Green");   colour(0, 255, 0);     delay(1000);
  Serial.println("Blue");    colour(0, 0, 255);     delay(1000);
  Serial.println("Purple");  colour(180, 0, 255);   delay(1000);
  Serial.println("Warm white"); colour(255, 160, 60); delay(1000);
}`;

const PIANO = `
const int BUZZER = 8;
const int KEY_C = 2;
const int KEY_E = 3;
const int KEY_G = 4;

void setup() {
  pinMode(KEY_C, INPUT_PULLUP);
  pinMode(KEY_E, INPUT_PULLUP);
  pinMode(KEY_G, INPUT_PULLUP);
  Serial.begin(9600);
}

void loop() {
  if (digitalRead(KEY_C) == LOW) {
    tone(BUZZER, 262);       // C4
  } else if (digitalRead(KEY_E) == LOW) {
    tone(BUZZER, 330);       // E4
  } else if (digitalRead(KEY_G) == LOW) {
    tone(BUZZER, 392);       // G4
  } else {
    noTone(BUZZER);
  }
  delay(10);
}`;

const HEAT = `
const int SENSOR = A0;   // TMP36 middle leg
const int FAN_LED = 7;   // stands in for a fan relay
const float LIMIT = 30.0;

void setup() {
  pinMode(FAN_LED, OUTPUT);
  Serial.begin(9600);
}

float readCelsius() {
  int raw = analogRead(SENSOR);
  float volts = raw * 5.0 / 1024.0;
  return (volts - 0.5) * 100.0;   // TMP36: 10 mV per °C, 0.5 V at 0 °C
}

void loop() {
  float t = readCelsius();
  Serial.print("Temperature: ");
  Serial.print(t);
  Serial.println(" C");
  if (t > LIMIT) {
    digitalWrite(FAN_LED, HIGH);
  } else {
    digitalWrite(FAN_LED, LOW);
  }
  delay(1000);
}`;

const DISTANCE = `
const int TRIG = 9;
const int ECHO = 10;
const int WARN = 13;

void setup() {
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  pinMode(WARN, OUTPUT);
  Serial.begin(9600);
}

long measureCm() {
  digitalWrite(TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH);     // a 10 µs pulse starts one measurement
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  long us = pulseIn(ECHO, HIGH); // how long the echo took, there and back
  return us * 0.0343 / 2;        // sound travels 0.0343 cm per µs
}

void loop() {
  long cm = measureCm();
  Serial.print("Distance: ");
  Serial.print(cm);
  Serial.println(" cm");
  if (cm < 20) {
    digitalWrite(WARN, HIGH);
  } else {
    digitalWrite(WARN, LOW);
  }
  delay(300);
}`;

const SERVO = `
#include <Servo.h>

Servo arm;

void setup() {
  arm.attach(9);
  Serial.begin(9600);
}

void loop() {
  for (int angle = 0; angle <= 180; angle += 10) {
    arm.write(angle);
    Serial.println(angle);
    delay(80);
  }
  for (int angle = 180; angle >= 0; angle -= 10) {
    arm.write(angle);
    delay(80);
  }
}`;

const LCD = `
#include <Wire.h>
#include <LiquidCrystal_I2C.h>

LiquidCrystal_I2C lcd(0x27, 16, 2);   // address 0x27 (some modules use 0x3F)
int seconds = 0;

void setup() {
  lcd.init();
  lcd.backlight();
  lcd.setCursor(0, 0);
  lcd.print("Hello, Lumen!");
}

void loop() {
  lcd.setCursor(0, 1);
  lcd.print("Up: ");
  lcd.print(seconds);
  lcd.print(" s");
  seconds = seconds + 1;
  delay(1000);
}`;

const PLANT = `
const int SOIL = A0;     // soil moisture sensor (analog)
const int LIGHT = A1;    // LDR divider
const int PUMP_LED = 7;  // stands in for a pump relay
const int DRY = 400;     // tune this for your sensor and soil

int readAverage(int pin) {
  long total = 0;
  for (int i = 0; i < 5; i++) {
    total += analogRead(pin);
    delay(10);
  }
  return total / 5;
}

void setup() {
  pinMode(PUMP_LED, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int moisture = readAverage(SOIL);
  int light = readAverage(LIGHT);
  Serial.print("Moisture ");
  Serial.print(moisture);
  Serial.print(" | Light ");
  Serial.println(light);
  if (moisture < DRY) {
    Serial.println("Soil is dry: watering");
    digitalWrite(PUMP_LED, HIGH);
    delay(2000);
    digitalWrite(PUMP_LED, LOW);
  }
  delay(1000);
}`;

const TOOLBOX = `
int presses = 0;

int doubled(int n) {
  return n * 2;
}

void setup() {
  Serial.begin(9600);
  for (int i = 1; i <= 3; i++) {
    Serial.print("Count ");
    Serial.println(i);
  }
  int x = doubled(21);
  if (x == 42) {
    Serial.println("Functions work!");
  }
  while (presses < 2) {
    presses++;
    Serial.print("presses = ");
    Serial.println(presses);
  }
}

void loop() {
}`;

const ENTRIES: Array<[string, LessonPackage]> = [
  // ─── Week 1: Meet Arduino ───────────────────────────────────────────────
  lesson('m1/w1l1', {
    overview: [
      p('An Arduino is a small computer on one board. It cannot run apps or a browser, but it can do one job forever: read sensors, decide, and switch things on and off. That is exactly what a security light, a water-tank alarm or an incubator needs.'),
      p('The most common board is the Arduino Uno. Its "brain" is a microcontroller chip, the ATmega328P: a processor, memory and input/output pins in one package.'),
      h('Microcontroller or computer?'),
      list(
        'A laptop runs an operating system and many programs. A microcontroller runs one program (a "sketch") as soon as it gets power.',
        'It starts in under a second, uses very little power and can run from a battery or a phone charger.',
        'It talks to the real world through pins: tiny connectors that can read or output a voltage.',
      ),
      diagram('uno-board', 'The parts of an Arduino Uno you will use in this course.'),
      tip('No board yet? Every lesson in this course has a simulator, so you can learn the code and the ideas today and build on real hardware later.'),
    ],
    wiring: [
      table(
        ['Part of the board', 'What it does'],
        [
          ['USB port', 'Power from a laptop or phone charger, and the link for uploading sketches'],
          ['Power jack', '7–12 V from a battery pack or adapter when there is no USB'],
          ['Digital pins 0–13', 'On/off inputs and outputs. Pins 0 and 1 are also used by USB serial'],
          ['PWM pins (~3, 5, 6, 9, 10, 11)', 'Can fake "in-between" levels, for dimming LEDs and controlling speed'],
          ['Analog pins A0–A5', 'Measure a voltage between 0 and 5 V (sensors, knobs)'],
          ['5V, 3.3V, GND', 'Power for your parts. GND is the common "0 V" every circuit must share'],
          ['Reset button', 'Restarts your sketch from the beginning'],
          ['"L" LED', 'A small LED wired to pin 13, handy for your first test'],
        ],
      ),
    ],
    specs: [
      table(
        ['Arduino Uno R3', 'Value'],
        [
          ['Microcontroller', 'ATmega328P'],
          ['Clock speed', '16 MHz'],
          ['Operating voltage', '5 V'],
          ['Recommended input (power jack)', '7–12 V'],
          ['Digital I/O pins', '14 (6 with PWM)'],
          ['Analog input pins', '6 (10-bit: values 0–1023)'],
          ['Current per I/O pin', '20 mA recommended (40 mA absolute maximum)'],
          ['Flash memory (program)', '32 KB (0.5 KB used by the bootloader)'],
          ['SRAM (variables)', '2 KB'],
          ['EEPROM (saved settings)', '1 KB'],
        ],
      ),
      warn('Never connect more than 5 V to a pin, and never draw more than about 20 mA from one pin. Motors and long LED strips need their own power supply.'),
    ],
    practice: [
      exercise('Look at the table above. Which pins would you use for (a) reading a temperature sensor that outputs a voltage, and (b) dimming an LED?', 'One job needs a measurement, the other needs an in-between output.', '(a) An analog pin such as A0. (b) A PWM pin marked ~, such as 9.'),
      exercise('Name two everyday machines in your home or market that probably contain a microcontroller.', undefined, 'Examples: a microwave, a washing machine, a digital scale, a TV remote, a POS terminal, an inverter.'),
    ],
  }),
  lesson('m1/w1l2', {
    simulator: true,
    internet: ['Downloading the Arduino IDE (once)'],
    overview: [
      p('You write Arduino programs, called sketches, in a simplified version of C++. Every sketch has two parts that the board calls for you.'),
      list('setup() runs once when the board powers on or resets: set pins and start communication here.', 'loop() then runs again and again, forever, as fast as it can.'),
      code(BLINK, 'Blink: the "hello world" of electronics.'),
      h('From laptop to board'),
      steps(
        'Install the free Arduino IDE from arduino.cc (needs internet once). On a phone, apps such as ArduinoDroid can upload over a USB OTG cable.',
        'Plug the board in with a USB cable.',
        'Choose Tools → Board → Arduino Uno, and Tools → Port → the port that appeared.',
        'Press Upload (the arrow). The IDE compiles your sketch and sends it to the board.',
        'The "L" LED starts blinking. Your sketch stays on the board even after you unplug it.',
      ),
      tip('The Serial Monitor (magnifier icon, top right of the IDE) shows text your sketch prints. You will use it to see what the board is thinking.'),
    ],
    code: [
      p('Run the sketch in the simulator. Then change both delay(1000) lines to delay(200) and run it again: the LED blinks five times faster.'),
      sim(BLINK, [{ kind: 'led', pin: 13, color: 'yellow', label: 'L (pin 13)' }]),
      table(
        ['Line', 'Meaning'],
        [
          ['pinMode(pin, OUTPUT)', 'This pin will drive something (LED, buzzer)'],
          ['digitalWrite(pin, HIGH)', 'Put 5 V on the pin'],
          ['digitalWrite(pin, LOW)', 'Put 0 V on the pin'],
          ['delay(ms)', 'Wait this many milliseconds (1000 ms = 1 s)'],
          ['//', 'A comment: notes for humans, ignored by the board'],
        ],
      ),
    ],
    specs: [
      table(
        ['Common upload problem', 'Fix'],
        [
          ['"Port" is greyed out', 'Try another USB cable: many charge-only cables carry no data'],
          ['avrdude: stk500_recv() not in sync', 'Wrong board or port selected, or something is plugged into pins 0/1'],
          ['Board not recognised (clone boards)', 'Install the CH340 USB driver for your operating system'],
          ['expected \';\' before', 'A line is missing its semicolon. The error points at the line after it'],
        ],
        'Troubleshooting',
      ),
    ],
    practice: [
      exercise('Make the LED do a "heartbeat": two quick flashes (100 ms on, 100 ms off), then a 700 ms pause.', 'You need four digitalWrite calls and four delays in loop().'),
    ],
  }),

  // ─── Week 2: Digital output ─────────────────────────────────────────────
  lesson('m2/w2l1', {
    simulator: true,
    hardware: ['LED', '220 Ω resistor', 'Breadboard and 2 jumper wires'],
    overview: [
      p('The built-in LED is useful, but real projects use external LEDs. An LED only lets current flow one way, and it needs a resistor to stop too much current from burning it (and the pin) out.'),
      h('Why the resistor?'),
      p('A red LED drops about 2 V. The pin gives 5 V, so 3 V is left across the resistor. For a safe 15 mA: R = V ÷ I = 3 ÷ 0.015 = 200 Ω. The nearest common value is 220 Ω.'),
      diagram('led-circuit', 'Pin 13 → 220 Ω resistor → LED long leg; LED short leg → GND.'),
      safety('Skipping the resistor can damage the LED and the Arduino pin. Always add one.'),
    ],
    wiring: [
      table(
        ['From', 'To'],
        [
          ['Arduino pin 13', 'One end of the 220 Ω resistor'],
          ['Other end of the resistor', 'LED long leg (anode, +)'],
          ['LED short leg (cathode, −, flat side)', 'Arduino GND'],
        ],
      ),
      tip('On a breadboard, the five holes in each short row are connected. The long side rails are connected along their length.'),
    ],
    code: [sim(BLINK.replaceAll('LED_BUILTIN', '13'), [{ kind: 'led', pin: 13, color: 'red', label: 'LED on pin 13' }])],
    specs: [
      table(
        ['LED colour', 'Typical forward voltage', 'Resistor at 5 V (~15 mA)'],
        [
          ['Red', '1.8–2.2 V', '220 Ω'],
          ['Yellow / amber', '2.0–2.2 V', '220 Ω'],
          ['Green', '2.0–3.0 V', '150–220 Ω'],
          ['Blue / white', '3.0–3.4 V', '100–150 Ω'],
        ],
      ),
      table(
        ['Problem', 'Check'],
        [
          ['LED never lights', 'Is it the right way round? Long leg towards the pin'],
          ['LED very dim', 'Resistor too large (e.g. 10 kΩ instead of 220 Ω: read the colour bands)'],
          ['Works on pin 13 only', 'You changed the wire but not the pin number in the code'],
        ],
        'Troubleshooting',
      ),
    ],
    practice: [
      exercise('Your LED has a forward voltage of 3.2 V and you want 10 mA. What resistor do you need from a 5 V pin?', 'R = (5 − 3.2) ÷ 0.010', '180 Ω (use the next common value, 180 Ω or 220 Ω).'),
    ],
  }),
  lesson('m2/w2l2', {
    simulator: true,
    hardware: ['Red, amber and green LEDs', '3 × 220 Ω resistors', 'Breadboard and wires'],
    overview: [
      p('Now control three LEDs to build a traffic light. This lesson introduces three tools you will use in every project: constants, functions and the Serial Monitor.'),
      list(
        'const int RED = 12; gives a pin a name. Change the wiring later and you only edit one line.',
        'A function like show(r, a, g, ms) packs repeated steps into one reusable command.',
        'Serial.println("Go") sends text to your laptop, so you can see what the sketch is doing.',
      ),
      tip('Nigerian traffic lights go red → red + amber → green → amber → red. The sketch follows the same order.'),
    ],
    wiring: [
      table(
        ['LED', 'Arduino pin', 'Through'],
        [
          ['Red', '12', '220 Ω to the long leg; short leg to GND'],
          ['Amber', '11', '220 Ω to the long leg; short leg to GND'],
          ['Green', '10', '220 Ω to the long leg; short leg to GND'],
        ],
      ),
      tip('Run one GND wire to the breadboard\'s blue rail and connect every short leg to that rail.'),
    ],
    code: [
      sim(TRAFFIC, [
        { kind: 'led', pin: 12, color: 'red', label: 'Red' },
        { kind: 'led', pin: 11, color: 'yellow', label: 'Amber' },
        { kind: 'led', pin: 10, color: 'green', label: 'Green' },
      ]),
    ],
    specs: [
      table(
        ['Serial function', 'What it does'],
        [
          ['Serial.begin(9600)', 'Start serial at 9600 baud (the Serial Monitor must use the same speed)'],
          ['Serial.print(x)', 'Print without a new line'],
          ['Serial.println(x)', 'Print, then start a new line'],
        ],
      ),
    ],
    practice: [
      exercise('Add a pedestrian phase: after red, flash the amber LED 4 times quickly before going to red + amber.', 'A for loop that runs 4 times, with digitalWrite HIGH/LOW and short delays inside.'),
    ],
  }),
  lesson('m2/w2l3', {
    overview: [p('Check what you learned about the board, sketches and LED circuits. You can take this quiz offline; your score syncs when you reconnect.')],
    quiz: [
      q('q1', 'Which function runs only once, when the board starts?', ['loop()', 'setup()', 'delay()'], 1, 'setup() runs once; loop() repeats forever.'),
      q('q2', 'Why does an LED need a resistor?', ['To make it brighter', 'To limit the current so the LED and pin are not damaged', 'Because LEDs only work on 3.3 V'], 1, 'Without a resistor the current is far too high.'),
      q('q3', 'What does delay(250) do?', ['Waits a quarter of a second', 'Waits 250 seconds', 'Blinks 250 times'], 0, 'delay takes milliseconds: 250 ms = 0.25 s.'),
      q('q4', 'Which LED leg goes towards the Arduino pin?', ['The short leg (cathode)', 'Either leg', 'The long leg (anode)'], 2, 'Current flows into the anode (long leg) and out of the cathode to GND.'),
    ],
  }),

  // ─── Week 3: Inputs ─────────────────────────────────────────────────────
  lesson('m3/w3l1', {
    simulator: true,
    hardware: ['Push button', 'LED + 220 Ω (or use the built-in LED)', 'Wires'],
    overview: [
      p('Outputs let the board act. Inputs let it notice. A push button is the simplest input: pressed or not pressed.'),
      p('A pin set as INPUT that is connected to nothing "floats" and reads random values. INPUT_PULLUP switches on a resistor inside the chip that holds the pin at HIGH. Wire the button between the pin and GND: pressing it pulls the pin LOW.'),
      diagram('button-pullup', 'Pin 2 → button → GND. The internal pull-up keeps the pin HIGH until you press.'),
      code('if (state == LOW) {\n  // pressed\n} else {\n  // not pressed\n}', 'if / else lets the sketch choose.'),
      tip('With INPUT_PULLUP the logic looks "backwards": LOW means pressed. That is normal.'),
    ],
    wiring: [
      table(['From', 'To'], [['Arduino pin 2', 'One leg of the button'], ['Opposite leg of the button', 'GND'], ['(Optional) pin 13', 'LED + 220 Ω to GND']]),
      tip('Four-leg buttons: the two legs on the same side are already connected. Use legs diagonally opposite to be safe.'),
    ],
    code: [
      p('Press and hold the virtual button. Watch the LED and the Serial Monitor.'),
      sim(BUTTON, [
        { kind: 'button', pin: 2, label: 'Button on pin 2' },
        { kind: 'led', pin: 13, color: 'red', label: 'LED on pin 13' },
      ]),
    ],
    specs: [
      table(
        ['Mode', 'Not pressed reads', 'Pressed reads', 'Extra parts'],
        [
          ['INPUT_PULLUP (button to GND)', 'HIGH', 'LOW', 'None'],
          ['INPUT + 10 kΩ pull-down (button to 5 V)', 'LOW', 'HIGH', '10 kΩ resistor to GND'],
        ],
      ),
      table(['Problem', 'Check'], [['Reads pressed randomly', 'Pin is floating: use INPUT_PULLUP'], ['One press counts many times', 'Switch bounce: add a short delay or check for a change of state']], 'Troubleshooting'),
    ],
    practice: [
      exercise('Make the button a toggle: each press switches the LED on or off and it stays that way.', 'Remember the previous reading in a variable. Act only when it was HIGH and is now LOW.'),
    ],
  }),
  lesson('m3/w3l2', {
    simulator: true,
    hardware: ['10 kΩ potentiometer', 'Wires'],
    overview: [
      p('Many sensors give a voltage that changes smoothly, not just on/off. The analog pins measure 0–5 V and turn it into a number from 0 to 1023 (10 bits).'),
      p('A potentiometer ("pot", or knob) is a voltage divider you can turn: one outer leg to 5 V, the other to GND, and the middle leg gives anything in between.'),
      diagram('voltage-divider', 'Turning the knob moves the middle leg between 0 V and 5 V.'),
      code('int waitMs = map(raw, 0, 1023, 50, 1000);', 'map() rescales a number from one range to another.'),
    ],
    wiring: [table(['Pot leg', 'Arduino'], [['Left', '5V'], ['Middle (wiper)', 'A0'], ['Right', 'GND']])],
    code: [
      p('Drag the knob. The reading and the blink speed change together.'),
      sim(KNOB, [
        { kind: 'pot', pin: 'A0', label: 'Knob on A0' },
        { kind: 'led', pin: 13, color: 'green', label: 'LED on pin 13' },
      ]),
    ],
    specs: [
      table(['analogRead value', 'Voltage on the pin'], [['0', '0 V'], ['512', '≈ 2.5 V'], ['1023', '≈ 5 V']], 'Each step is about 4.9 mV (5 V ÷ 1024).'),
    ],
    practice: [
      exercise('Convert the reading to volts and print it with two decimals.', 'float volts = raw * 5.0 / 1024.0; then Serial.println(volts);'),
    ],
  }),
  lesson('m3/w3l3', {
    simulator: true,
    hardware: ['LDR (light-dependent resistor)', '10 kΩ resistor', 'LED + 220 Ω'],
    overview: [
      p('A light-dependent resistor (LDR) has high resistance in the dark and low resistance in light. Put it in a voltage divider with a 10 kΩ resistor and the analog reading follows the light level.'),
      p('This is how automatic security lights work: if the reading drops below a threshold, switch the lamp on.'),
      tip('Measure first, then decide. Print the readings in your room in daylight and with the sensor covered, and pick a threshold between them.'),
    ],
    wiring: [
      table(['From', 'To'], [['5V', 'One leg of the LDR'], ['Other LDR leg', 'A0 and one end of the 10 kΩ resistor'], ['Other end of the 10 kΩ', 'GND'], ['Pin 9', '220 Ω → LED → GND (the "lamp")']]),
      diagram('voltage-divider', 'The LDR is the top half of the divider, the 10 kΩ resistor the bottom half.'),
    ],
    code: [
      p('Slide the light level down to "night" and watch the lamp switch on.'),
      sim(LIGHT, [
        { kind: 'sensor', pin: 'A0', label: 'Light on the LDR', min: 0, max: 1023, initial: 700 },
        { kind: 'led', pin: 9, color: 'white', label: 'Lamp on pin 9' },
      ]),
    ],
    specs: [
      table(['Condition', 'Typical LDR resistance', 'Typical reading (10 kΩ divider)'], [['Bright daylight', '< 1 kΩ', '900+'], ['Indoor light', '5–20 kΩ', '350–650'], ['Dark', '> 100 kΩ', '< 100']], 'Values vary a lot between LDRs.'),
    ],
    practice: [
      exercise('Stop the lamp flickering at dusk by adding hysteresis: switch on below 300 but only switch off above 400.', 'Keep a variable lampOn. Use two thresholds.'),
    ],
  }),
  lesson('m3/w3l4', {
    overview: [p('A short check on inputs: buttons, analog readings and thresholds.')],
    quiz: [
      q('q1', 'With INPUT_PULLUP and a button wired to GND, what does digitalRead return when the button is pressed?', ['HIGH', 'LOW', '1023'], 1, 'Pressing connects the pin to GND, so it reads LOW.'),
      q('q2', 'analogRead returns 512. Roughly what voltage is on the pin?', ['0.5 V', '2.5 V', '5 V'], 1, '512 is about half of 1023, so about half of 5 V.'),
      q('q3', 'What does map(x, 0, 1023, 0, 255) do?', ['Draws a map', 'Rescales x from 0–1023 to 0–255', 'Rounds x'], 1, 'map() converts between ranges.'),
      q('q4', 'Your light sensor flickers the lamp on and off at dusk. A good fix is:', ['Two thresholds (hysteresis)', 'A bigger LED', 'Removing the resistor'], 0, 'Different on and off thresholds stop the rapid switching.'),
    ],
  }),

  // ─── Week 4: Analog output and sound ────────────────────────────────────
  lesson('m4/w4l1', {
    simulator: true,
    hardware: ['LED + 220 Ω on pin 9'],
    overview: [
      p('Digital pins can only give 0 V or 5 V. PWM (pulse-width modulation) switches the pin on and off about 490 times a second. The share of time it is on, the duty cycle, controls how bright an LED looks or how fast a motor turns.'),
      diagram('pwm-wave', 'Same frequency, different duty cycles: 25%, 50%, 75%.'),
      code('analogWrite(9, 128);  // about 50% duty cycle', 'analogWrite takes 0 (off) to 255 (fully on).'),
      warn('Only pins marked ~ (3, 5, 6, 9, 10, 11 on the Uno) can do PWM.'),
    ],
    wiring: [table(['From', 'To'], [['Pin 9', '220 Ω → LED long leg'], ['LED short leg', 'GND']])],
    code: [sim(FADE, [{ kind: 'led', pin: 9, color: 'blue', label: 'LED on pin 9 (PWM)' }])],
    specs: [table(['Value', 'Duty cycle'], [['0', '0% (off)'], ['64', '25%'], ['128', '50%'], ['191', '75%'], ['255', '100%']])],
    practice: [exercise('Combine lessons: let the knob on A0 set the LED brightness.', 'analogWrite(9, analogRead(A0) / 4);')],
  }),
  lesson('m4/w4l2', {
    simulator: true,
    hardware: ['RGB LED (common cathode)', '3 × 220 Ω resistors'],
    overview: [
      p('An RGB LED is three LEDs (red, green, blue) in one package. Mix their brightness with PWM and you can make almost any colour, the same way a phone screen does.'),
      p('In a common-cathode RGB LED the longest leg goes to GND. (Common-anode LEDs go to 5 V instead, and the logic is inverted: 0 is fully on.)'),
    ],
    wiring: [table(['RGB leg', 'Arduino'], [['Red', '220 Ω → pin 9'], ['Common (longest)', 'GND'], ['Green', '220 Ω → pin 10'], ['Blue', '220 Ω → pin 11']])],
    code: [sim(RGB, [{ kind: 'rgb', pins: [9, 10, 11], label: 'RGB LED on 9, 10, 11' }])],
    specs: [table(['Colour', 'R', 'G', 'B'], [['Yellow', '255', '255', '0'], ['Cyan', '0', '255', '255'], ['Orange', '255', '80', '0'], ['Off', '0', '0', '0']])],
    practice: [exercise('Make a "mood lamp" that fades smoothly from red to blue and back.', 'Use one for loop where red goes down while blue goes up.')],
  }),
  lesson('m4/w4l3', {
    simulator: true,
    hardware: ['Passive buzzer', '3 push buttons'],
    overview: [
      p('tone(pin, frequency) makes a square wave on a pin. Connect a passive buzzer and you hear a note; noTone(pin) stops it.'),
      p('With three buttons you have a mini piano. This lesson combines inputs, decisions and output.'),
      table(['Note', 'Frequency'], [['C4', '262 Hz'], ['D4', '294 Hz'], ['E4', '330 Hz'], ['F4', '349 Hz'], ['G4', '392 Hz'], ['A4', '440 Hz']]),
      warn('Active buzzers (they beep with plain 5 V) cannot play notes. For tunes you need a passive buzzer.'),
    ],
    wiring: [table(['From', 'To'], [['Pin 8', 'Buzzer +'], ['Buzzer −', 'GND'], ['Pins 2, 3, 4', 'One leg of each button (other leg to GND)']])],
    code: [
      p('The simulator shows the note being played instead of making a sound.'),
      sim(PIANO, [
        { kind: 'button', pin: 2, label: 'C' },
        { kind: 'button', pin: 3, label: 'E' },
        { kind: 'button', pin: 4, label: 'G' },
        { kind: 'buzzer', pin: 8, label: 'Buzzer on pin 8' },
      ]),
    ],
    practice: [exercise('Add a fourth button on pin 5 that plays A4 (440 Hz).')],
  }),

  // ─── Week 5: Sensors and modules ────────────────────────────────────────
  lesson('m5/w5l1', {
    simulator: true,
    hardware: ['TMP36 temperature sensor', 'LED + 220 Ω'],
    overview: [
      p('The TMP36 outputs 0.5 V at 0 °C and adds 10 mV for every degree. Read the voltage, then convert it: °C = (volts − 0.5) × 100.'),
      p('This lesson introduces float variables (numbers with decimals) and your own function that returns a value.'),
      warn('Check the flat face of the TMP36 before wiring: with the flat side facing you, the legs are 5V, signal, GND from left to right. Wired backwards it gets hot quickly: unplug at once.'),
    ],
    wiring: [table(['TMP36 leg (flat side facing you)', 'Arduino'], [['Left', '5V'], ['Middle', 'A0'], ['Right', 'GND'], ['Pin 7', 'LED + 220 Ω (stands in for a fan)']])],
    code: [
      sim(HEAT, [
        { kind: 'sensor', pin: 'A0', label: 'Room temperature', unit: '°C', min: -10, max: 60, initial: 27, model: 'tmp36' },
        { kind: 'led', pin: 7, color: 'blue', label: 'Fan on pin 7' },
      ]),
    ],
    specs: [table(['Sensor', 'Range', 'Output'], [['TMP36', '−40 to 125 °C', '10 mV/°C, 0.5 V offset'], ['LM35', '0 to 100 °C (basic wiring)', '10 mV/°C, no offset'], ['DHT11 (digital)', '0 to 50 °C, plus humidity', 'Needs a library']])],
    practice: [exercise('Also print the temperature in Fahrenheit.', 'F = C × 9 / 5 + 32')],
  }),
  lesson('m5/w5l2', {
    simulator: true,
    hardware: ['HC-SR04 ultrasonic sensor', 'LED or buzzer'],
    overview: [
      p('The HC-SR04 measures distance like a bat. It sends a short burst of ultrasound and times the echo. Sound travels about 343 m/s, or 0.0343 cm per microsecond. The echo goes there and back, so divide by 2.'),
      diagram('ultrasonic', 'Trigger pulse out, echo pulse back: the echo length is the round-trip time.'),
      p('pulseIn(pin, HIGH) measures how long a pin stays HIGH, in microseconds.'),
    ],
    wiring: [table(['HC-SR04', 'Arduino'], [['VCC', '5V'], ['Trig', '9'], ['Echo', '10'], ['GND', 'GND']])],
    code: [
      p('Move the virtual object closer than 20 cm to trigger the warning LED: a parking sensor.'),
      sim(DISTANCE, [
        { kind: 'ultrasonic', trig: 9, echo: 10, label: 'Object distance' },
        { kind: 'led', pin: 13, color: 'red', label: 'Warning LED' },
      ]),
    ],
    specs: [table(['HC-SR04', 'Value'], [['Range', '2 cm – 4 m'], ['Resolution', '~0.3 cm'], ['Supply', '5 V, ~15 mA'], ['Beam angle', '~15°']])],
    practice: [exercise('Make the LED blink faster as the object gets closer.', 'Use the distance as the delay, with a minimum.')],
  }),
  lesson('m5/w5l3', {
    simulator: true,
    hardware: ['SG90 micro servo'],
    overview: [
      p('A servo motor turns to an angle you choose (0–180°) and holds it: steering, small robot arms, automatic door latches.'),
      p('The Servo library does the timing for you. #include <Servo.h> at the top, create a Servo object, attach it to a pin, then write an angle.'),
      safety('Small SG90 servos can run from the 5V pin for testing. Bigger servos and more than one servo need a separate 5–6 V supply with GND shared with the Arduino.'),
    ],
    wiring: [table(['Servo wire', 'Arduino'], [['Brown / black', 'GND'], ['Red', '5V'], ['Orange / yellow (signal)', 'Pin 9']])],
    code: [sim(SERVO, [{ kind: 'servo', pin: 9, label: 'Servo on pin 9' }])],
    specs: [table(['SG90', 'Value'], [['Rotation', '0–180°'], ['Torque', '~1.8 kg·cm'], ['Voltage', '4.8–6 V'], ['Signal', '50 Hz pulse, 0.5–2.5 ms']])],
    practice: [exercise('Use the knob on A0 to point the servo.', 'arm.write(map(analogRead(A0), 0, 1023, 0, 180));')],
  }),
  lesson('m5/w5l4', {
    simulator: true,
    hardware: ['16×2 LCD with I2C backpack'],
    internet: ['Installing the LiquidCrystal_I2C library (once)'],
    overview: [
      p('A 16×2 LCD shows two lines of 16 characters, so your project can show readings without a laptop. An I2C "backpack" reduces the wiring to four wires.'),
      p('I2C is a shared two-wire bus: SDA (data) and SCL (clock). On the Uno these are A4 and A5.'),
      tip('Blank screen? Turn the small blue contrast screw on the backpack. Still nothing? The address may be 0x3F instead of 0x27; an "I2C scanner" sketch will tell you.'),
    ],
    wiring: [table(['LCD backpack', 'Arduino Uno'], [['GND', 'GND'], ['VCC', '5V'], ['SDA', 'A4'], ['SCL', 'A5']])],
    code: [
      p('Install "LiquidCrystal I2C" from the IDE\'s Library Manager (once, needs internet). The simulator includes it.'),
      sim(LCD, [{ kind: 'lcd', label: '16×2 LCD (I2C 0x27)' }]),
    ],
    specs: [table(['Command', 'Effect'], [['lcd.setCursor(col, row)', 'Move to column 0–15, row 0–1'], ['lcd.print(x)', 'Write text or a number'], ['lcd.clear()', 'Wipe the screen'], ['lcd.backlight()', 'Light on']])],
    practice: [exercise('Show the temperature from the TMP36 lesson on the LCD, updated every second.')],
  }),

  // ─── Week 6: Build projects ─────────────────────────────────────────────
  lesson('m6/w6l1', {
    simulator: true,
    overview: [
      p('Before the final project, a quick tour of the programming tools you have been using, all in one place.'),
      table(
        ['Tool', 'Example', 'Use it to'],
        [
          ['Variable', 'int count = 0;', 'Remember a value'],
          ['Types', 'int, long, float, bool', 'Whole numbers, big numbers, decimals, true/false'],
          ['Condition', 'if (t > 30) { … } else { … }', 'Choose what to do'],
          ['for loop', 'for (int i = 0; i < 5; i++)', 'Repeat a known number of times'],
          ['while loop', 'while (x < 10) { … }', 'Repeat until something changes'],
          ['Function', 'int doubled(int n) { return n * 2; }', 'Name and reuse a piece of logic'],
        ],
      ),
      warn('int on the Uno only holds −32,768 to 32,767. Use long (or unsigned long) for millis() and microsecond timings.'),
    ],
    code: [p('Run this and read the Serial Monitor line by line. Predict each line before you run it.'), sim(TOOLBOX, [])],
    practice: [
      exercise('Write a function float average(int a, int b, int c) that returns the average of three readings.', 'Divide by 3.0, not 3, to keep the decimals.', 'float average(int a, int b, int c) { return (a + b + c) / 3.0; }'),
      exercise('Replace delay() with millis() so an LED blinks while the sketch still reads a button instantly.', 'Store unsigned long last = millis(); and toggle when millis() - last >= 500.'),
    ],
  }),
  lesson('m6/w6l2', {
    simulator: true,
    hardware: ['Soil moisture sensor', 'LDR + 10 kΩ', 'LED (or relay + small pump)'],
    overview: [
      p('Your final project is a smart plant monitor: it measures soil moisture and light, prints a report and "waters" the plant when the soil is dry. It combines analog inputs, averaging, functions, conditions and an output.'),
      steps(
        'Wire and test each sensor on its own first (print the raw readings).',
        'Record readings for dry soil and freshly watered soil; pick DRY between them.',
        'Add the watering logic with the LED standing in for the pump.',
        'Only then connect a relay module and pump, with the pump on its own supply.',
      ),
      safety('Keep water away from the Arduino and the mains. Use a 5 V relay module and a low-voltage DC pump; never switch mains (230 V) on a breadboard.'),
    ],
    wiring: [table(['Part', 'Arduino'], [['Soil sensor VCC / GND / AO', '5V / GND / A0'], ['LDR divider middle', 'A1'], ['Pump LED (or relay IN)', 'Pin 7']])],
    code: [
      sim(PLANT, [
        { kind: 'sensor', pin: 'A0', label: 'Soil moisture', min: 0, max: 1023, initial: 600 },
        { kind: 'sensor', pin: 'A1', label: 'Light', min: 0, max: 1023, initial: 700 },
        { kind: 'led', pin: 7, color: 'blue', label: 'Pump on pin 7' },
      ]),
    ],
    specs: [
      table(
        ['Symptom', 'Likely cause', 'Fix'],
        [
          ['Readings jump around', 'Electrical noise', 'Average several readings (readAverage)'],
          ['Pump runs non-stop', 'DRY threshold wrong way round for your sensor', 'Some sensors read HIGH when dry: swap the comparison'],
          ['Arduino resets when the pump starts', 'Pump drawing power from the Arduino', 'Give the pump its own supply, share GND'],
          ['Sensor corrodes after a week', 'Resistive probes corrode with constant power', 'Power the sensor from a pin only while reading, or use a capacitive sensor'],
        ],
        'Troubleshooting',
      ),
    ],
    practice: [
      exercise('Extend the project: only water at night (light reading low), and never more than once every 6 hours.', 'Use millis() to remember when you last watered.'),
      exercise('Write down your project as a short report: the problem, your wiring table, your thresholds and how you tested them. That report is your portfolio piece.'),
    ],
  }),
  lesson('m6/w6l3', {
    overview: [p('Final check. Pass this to complete the course and earn your certificate.')],
    quiz: [
      q('q1', 'Which pins on the Uno can use analogWrite()?', ['Any digital pin', 'The ~ pins: 3, 5, 6, 9, 10, 11', 'A0 to A5'], 1, 'Only PWM pins can produce analogWrite output.'),
      q('q2', 'An HC-SR04 echo lasts 1166 µs. About how far is the object?', ['20 cm', '40 cm', '200 cm'], 0, '1166 × 0.0343 ÷ 2 ≈ 20 cm.'),
      q('q3', 'A TMP36 reads 0.75 V. What is the temperature?', ['7.5 °C', '25 °C', '75 °C'], 1, '(0.75 − 0.5) × 100 = 25 °C.'),
      q('q4', 'Your Arduino resets every time the pump switches on. What is the best fix?', ['Add a longer delay()', 'Power the pump from its own supply and share GND', 'Use a smaller resistor on the LED'], 1, 'Motors draw large currents that pull the Arduino\'s supply down.'),
      q('q5', 'Which type should store the value of millis()?', ['int', 'unsigned long', 'bool'], 1, 'millis() quickly exceeds the int range; it returns an unsigned long.'),
    ],
  }),
];

export const ARDUINO_PACKAGES: Record<string, LessonPackage> = Object.fromEntries(ENTRIES);
