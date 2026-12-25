import SwiftUI

struct ContentView: View {
    @Environment(AppModel.self) private var model
    @State private var email = ""
    @State private var password = ""
    @State private var showingSignUp = false

    var body: some View {
        NavigationStack {
            Group {
                if model.isAuthenticated {
                    dashboard
                } else {
                    signInForm
                }
            }
            .navigationTitle("School Hub")
            .toolbar {
                if model.isAuthenticated {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button("Выйти") { Task { await model.signOut() } }
                    }
                }
            }
        }
        .task { await model.restoreSession() }
        .tint(.indigo)
    }

    private var signInForm: some View {
        VStack(spacing: 18) {
            Spacer()
            Image(systemName: "graduationcap.fill")
                .font(.system(size: 48, weight: .semibold))
                .foregroundStyle(.indigo)
            Text("Твоя школьная жизнь — в одном месте")
                .font(.title2.bold())
                .multilineTextAlignment(.center)

            VStack(spacing: 12) {
                TextField("Электронная почта", text: $email)
                    .textContentType(.emailAddress)
                    .keyboardType(.emailAddress)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .textFieldStyle(.roundedBorder)

                SecureField("Пароль", text: $password)
                    .textContentType(showingSignUp ? .newPassword : .password)
                    .textFieldStyle(.roundedBorder)
            }

            Button {
                Task {
                    if showingSignUp {
                        await model.signUp(email: email, password: password)
                    } else {
                        await model.signIn(email: email, password: password)
                    }
                }
            } label: {
                HStack {
                    if model.isLoading { ProgressView().tint(.white) }
                    Text(showingSignUp ? "Создать аккаунт" : "Войти")
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 13)
            }
            .buttonStyle(.borderedProminent)
            .disabled(model.isLoading || email.isEmpty || password.count < 8)

            Button(showingSignUp ? "Уже есть аккаунт? Войти" : "Создать аккаунт") {
                showingSignUp.toggle()
                model.errorMessage = nil
            }
            .font(.footnote)

            if let message = model.errorMessage {
                Text(message)
                    .font(.footnote)
                    .foregroundStyle(.red)
                    .multilineTextAlignment(.center)
            }
            Spacer()
        }
        .padding(24)
    }

    private var dashboard: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                VStack(alignment: .leading, spacing: 5) {
                    Text("SCHOOL HUB")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(.secondary)
                    Text(model.displayName.isEmpty ? "Твоё расписание" : "Привет, \(model.displayName)")
                        .font(.largeTitle.bold())
                    Text("Класс \(model.className)")
                        .foregroundStyle(.secondary)
                }

                if let result = model.nextLesson {
                    VStack(alignment: .leading, spacing: 10) {
                        Text(result.isCurrent ? "СЕЙЧАС ИДЁТ" : "СЛЕДУЮЩИЙ УРОК")
                            .font(.caption.weight(.bold))
                            .foregroundStyle(.secondary)
                        Text(result.lesson.subject)
                            .font(.title.bold())
                        Label("Кабинет: \(result.lesson.room ?? "—")", systemImage: "door.left.hand.open")
                        Label(
                            result.isCurrent ? "До конца урока" : "Начало урока",
                            systemImage: "clock"
                        )
                        Text(result.isCurrent ? result.lesson.endsAt.formatted(date: .omitted, time: .shortened) : result.lesson.startsAt.formatted(date: .omitted, time: .shortened))
                            .font(.title3.monospacedDigit().weight(.semibold))
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(20)
                    .background(.indigo.opacity(0.13), in: RoundedRectangle(cornerRadius: 24))
                } else {
                    ContentUnavailableView(
                        "Ближайших уроков нет",
                        systemImage: "calendar",
                        description: Text("Проверь расписание или обнови данные.")
                    )
                }

                HStack {
                    Text("Расписание недели")
                        .font(.title2.bold())
                    Spacer()
                    Button {
                        Task { await model.refresh() }
                    } label: {
                        Image(systemName: "arrow.clockwise")
                    }
                    .accessibilityLabel("Обновить расписание")
                }

                ForEach(model.lessons) { lesson in
                    HStack(spacing: 14) {
                        Text(String(lesson.lesson_number))
                            .font(.headline.monospacedDigit())
                            .frame(width: 30, height: 36)
                            .background(.secondary.opacity(0.12), in: RoundedRectangle(cornerRadius: 10))
                        VStack(alignment: .leading, spacing: 3) {
                            Text(lesson.subject).font(.body.weight(.semibold))
                            Text("Кабинет \(lesson.room ?? "—")")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                        Spacer()
                        Text("\(lesson.start_time.prefix(5))–\(lesson.end_time.prefix(5))")
                            .font(.caption.monospacedDigit())
                            .foregroundStyle(.secondary)
                    }
                    .padding(12)
                    .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 14))
                }

                if let message = model.errorMessage {
                    Text(message).font(.footnote).foregroundStyle(.red)
                }
            }
            .padding()
        }
        .refreshable { await model.refresh() }
    }
}
