
const readlineSync = require("readline-sync");

const testAuthentication = async () => {
  try {
    const email = readlineSync.question("Admin Email: ");

    const password = readlineSync.question(
      "Admin Password: ",
      { hideEchoBack: true }
    );

    // Step 1: Test login API
    const loginResponse = await fetch(
      "http://localhost:5000/api/auth/login",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          password,
        }),
      }
    );

    const loginData = await loginResponse.json();

    console.log("\nLogin Status:", loginResponse.status);

    if (!loginResponse.ok || !loginData.success) {
      throw new Error(
        loginData.message || "Login failed."
      );
    }

    console.log("✅ Admin login successful!");
    console.log("Role:", loginData.user.role);

    const token = loginData.token;

    // Step 2: Test protected /me API
    const profileResponse = await fetch(
      "http://localhost:5000/api/auth/me",
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    const profileData = await profileResponse.json();

    if (!profileResponse.ok || !profileData.success) {
      throw new Error("Protected profile API failed.");
    }

    console.log("\n✅ JWT authentication successful!");
    console.log("Authenticated User:", profileData.user.name);
    console.log("Authenticated Role:", profileData.user.role);

    console.log("\n🎉 AUTHENTICATION TEST PASSED!");

  } catch (error) {
    console.error("\n❌ Authentication Test Failed:", error.message);
    process.exitCode = 1;
  }
};

testAuthentication();
